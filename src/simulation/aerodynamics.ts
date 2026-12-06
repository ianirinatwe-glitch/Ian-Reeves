/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { getCrossSectionalArea } from "./drag.ts";

export interface AerodynamicInputs {
  diameter: number;         // m
  length: number;           // m
  noseconeLength: number;   // m
  noseconeType: "conical" | "ogive" | "karman" | "elliptical";
  finSpan: number;          // m
  finRootChord: number;     // m
  finTipChord: number;      // m
  numFins: number;          // 3 or 4
  velocity: number;         // m/s
  altitude: number;         // m
  angleOfAttack: number;    // degrees (0 - 15)
}

export interface CFDResults {
  mach: number;
  reynolds: number;
  dynamicPressure: number;  // Pa
  dragCoefficient: number;
  dragForce: number;        // N
  flowRegime: "Subsonic" | "Transonic" | "Supersonic";
  skinFrictionCd: number;
  waveDragCd: number;
  finsCd: number;
  pressureGrid: { x: number; y: number; pressure: number; velocityX: number; velocityY: number }[];
  streamlines: { path: { x: number; y: number }[] }[];
  cg: number;               // m from tip
  cp: number;               // m from tip
  staticMargin: number;     // caliber stability margin
  stabilityStatus: "Stable" | "Unstable" | "Marginal";
}

export interface WindTunnelPoint {
  velocity: number;
  angleOfAttack: number;
  mach: number;
  dragForce: number;
  liftForce: number;
  dynamicPressure: number;
  pitchingMoment: number;   // N·m
  stabilityMargin: number;  // calibers (e.g., 1.5)
}

export interface WindTunnelSweepResults {
  sweepPoints: WindTunnelPoint[];
  maxDrag: number;
  maxLift: number;
  peakDynamicPressure: number;
  criticalMach: number;     // Mach boundary of stability
  mostEfficientSpeed: number; // m/s (highest L/D ratio)
}

export interface NoseconeComparison {
  type: "conical" | "ogive" | "karman" | "elliptical";
  name: string;
  cd: number;
  dragForce: number;
  apogeeGain: number;      // m vs current selection
  rangeGain: number;       // m
}

export interface OptimizationResults {
  comparisons: NoseconeComparison[];
  bestType: "conical" | "ogive" | "karman" | "elliptical";
  recommendedDesignName: string;
  efficiencyImprovementPct: number;
  estimatedApogeeIncrease: number;
  estimatedDragReductionPct: number;
}

// Fluid physical constants
export const AIR_GAS_CONSTANT = 287.05; // J/(kg·K)
export const DYNAMIC_VISCOSITY_SEA_LEVEL = 1.81e-5; // Pa·s

/**
 * Solves standard US Standard Atmosphere at given height for temperature, pressure, density, speed of sound.
 */
export function getAtmosphereAtHeight(altitude: number): {
  density: number;
  pressure: number;
  temperature: number;
  speedOfSound: number;
} {
  // Simple atmospheric model
  const seaLevelTemp = 288.15; // K
  const lapseRate = 0.0065;   // K/m
  const R = AIR_GAS_CONSTANT;
  const g = 9.80665;          // m/s^2
  
  let temperature = seaLevelTemp - lapseRate * altitude;
  if (temperature < 216.65) {
    temperature = 216.65; // tropopause limit
  }
  
  // Exponential density decay
  const density = 1.225 * Math.exp(-altitude / 8500);
  const pressure = density * R * temperature;
  const speedOfSound = Math.sqrt(1.4 * R * temperature);
  
  return { density, pressure, temperature, speedOfSound };
}

/**
 * Computes aerodynamic coefficients based on flight regimes and rocket specifications.
 */
export function calculateCFD(inputs: AerodynamicInputs, dryMass: number = 12.5, propellantMass: number = 10.0): CFDResults {
  const {
    diameter,
    length,
    noseconeLength,
    noseconeType,
    finSpan,
    finRootChord,
    finTipChord,
    numFins,
    velocity,
    altitude,
    angleOfAttack
  } = inputs;

  // --- BARROWMAN EQUATIONS FOR CP & CG ---
  const totalLength = noseconeLength + length;
  
  // 1. Nosecone Center of Pressure (measured from tip in meters)
  let xcpNose = 0.466 * noseconeLength;
  if (noseconeType === "conical") {
    xcpNose = 0.667 * noseconeLength;
  } else if (noseconeType === "elliptical") {
    xcpNose = 0.5 * noseconeLength;
  } else if (noseconeType === "karman") {
    xcpNose = 0.437 * noseconeLength;
  }
  const cnNose = 2.0;

  // 2. Fins Center of Pressure and Normal Force Slope
  const xf = totalLength - finRootChord; // Leading edge of root chord
  const ds = Math.max(0, finRootChord - finTipChord); // sweep distance estimate
  
  // Barrowman fin CP location from root leading edge
  const xcpFinRoot = (ds * (finRootChord + 2 * finTipChord)) / (3 * Math.max(0.01, finRootChord + finTipChord)) +
    (1/6) * (finRootChord + finTipChord - (finRootChord * finTipChord) / Math.max(0.01, finRootChord + finTipChord));
  const xcpFins = xf + xcpFinRoot;

  // Fin normal force slope
  const cnFins = (4 * numFins * Math.pow(finSpan / Math.max(0.01, diameter), 2)) / 
    (1 + Math.sqrt(1 + Math.pow((2 * finSpan) / Math.max(0.01, finRootChord + finTipChord), 2)));

  // Combine Nosecone and Fins CP
  let cp = (cnNose * xcpNose + cnFins * xcpFins) / Math.max(0.1, cnNose + cnFins);
  cp = Math.max(0.1 * totalLength, Math.min(0.99 * totalLength, cp));

  // 3. Center of Gravity (CG)
  // Weighted layout of structural masses
  const totalMass = dryMass + propellantMass;
  const momentDry = dryMass * (
    0.10 * (0.4 * noseconeLength) +                       // nose cone payload
    0.30 * (noseconeLength + 0.5 * length) +              // body tube cylinder
    0.12 * (noseconeLength + 0.3 * length) +              // recovery chute mechanism
    0.08 * (totalLength - 0.2 * finRootChord) +           // fins mass center
    0.40 * (totalLength - 0.1)                             // empty casing/thrust block
  );
  const momentPropellant = propellantMass * (totalLength - 0.25); // Propellant in engine casing
  let cg = (momentDry + momentPropellant) / Math.max(0.1, totalMass);
  cg = Math.max(0.12 * totalLength, Math.min(0.88 * totalLength, cg));

  // Static margin in calibers (relative to rocket diameter)
  const staticMargin = (cp - cg) / Math.max(0.01, diameter);

  // Classification status flag
  let stabilityStatus: "Stable" | "Unstable" | "Marginal" = "Stable";
  if (staticMargin < 0) {
    stabilityStatus = "Unstable";
  } else if (staticMargin < 1.0) {
    stabilityStatus = "Marginal";
  }

  const area = getCrossSectionalArea(diameter);
  const { density, pressure, speedOfSound } = getAtmosphereAtHeight(altitude);
  
  const mach = Math.max(0.01, velocity / speedOfSound);
  
  // Reynolds calculation
  // Viscosity increases with temperature (Sutherland's law approximation, here constant is good)
  const mu = DYNAMIC_VISCOSITY_SEA_LEVEL;
  const reynolds = (density * Math.max(0.1, velocity) * length) / mu;
  
  // Dynamic pressure math (q = 0.5 * rho * V^2)
  const dynamicPressure = 0.5 * density * velocity * velocity;
  
  // Flow Regime classification
  let flowRegime: "Subsonic" | "Transonic" | "Supersonic" = "Subsonic";
  if (mach >= 0.8 && mach <= 1.2) {
    flowRegime = "Transonic";
  } else if (mach > 1.2) {
    flowRegime = "Supersonic";
  }

  // Calculate Nosecone Coefficient Contribution
  let noseCdBase = 0.15;
  if (noseconeType === "conical") noseCdBase = 0.38;
  else if (noseconeType === "ogive") noseCdBase = 0.22;
  else if (noseconeType === "karman") noseCdBase = 0.15; // Sears-Haack optimization
  else if (noseconeType === "elliptical") noseCdBase = 0.18;

  // Mach wave drag corrections
  let waveCd = 0;
  if (flowRegime === "Transonic") {
    const transonicPeakFraction = (mach - 0.8) / 0.4; // 0 to 1
    const peakMultiplier = noseconeType === "elliptical" ? 2.8 : noseconeType === "conical" ? 2.1 : 1.6;
    waveCd = noseCdBase * (peakMultiplier - 1.0) * Math.sin(transonicPeakFraction * Math.PI);
  } else if (flowRegime === "Supersonic") {
    const MachFactorNominal = 0.8 / (mach * mach);
    if (noseconeType === "conical") {
      waveCd = 0.28 * MachFactorNominal;
    } else if (noseconeType === "elliptical") {
      waveCd = 0.42 * MachFactorNominal;
    } else {
      waveCd = 0.12 * MachFactorNominal;
    }
  }

  // Fin Drag Contribution (Using aspect ratio skin friction and induced drag)
  const finArea = finSpan * ((finRootChord + finTipChord) / 2);
  const finAspectRatio = (finSpan * finSpan) / Math.max(0.01, finArea);
  
  // Planform skin friction coefficient (turbulent approximation)
  const cfFin = 0.074 / Math.pow(Math.max(reynolds, 1e4), 0.2);
  const finsCd = (numFins * 2 * finArea * cfFin * (1.2)) / area; // Area normalized config

  // Body Skin Friction Contribution
  const skinFrictionCd = 0.455 / Math.pow(Math.max(Math.log10(reynolds), 2), 2.58);

  // Total Drag Coefficient
  const finalLeadCd = noseCdBase + waveCd + skinFrictionCd + finsCd;
  
  // Add angle of attack draft (Lift-induced drag multiplier)
  const alphaRad = (angleOfAttack * Math.PI) / 180;
  // Dynamic lift coefficient approximation for stable wings
  const liftSlope = 2 * Math.PI * finAspectRatio;
  const liftCoeff = liftSlope * alphaRad;
  const inducedDragCd = (liftCoeff * liftCoeff) / (Math.PI * finAspectRatio * 0.8);
  
  const totalCd = finalLeadCd + inducedDragCd;
  const dragForce = totalCd * dynamicPressure * area;

  // Let's create a beautiful, physical 2D cross-section mesh grid representing flow around the rocket (Pressure and velocity flowfields)
  // CFD grid mesh size 12x12
  const pressureGrid: { x: number; y: number; pressure: number; velocityX: number; velocityY: number }[] = [];
  const bodyLen = length;
  const halfD = diameter / 2;

  for (let indexX = 0; indexX <= 12; indexX++) {
    const xFraction = indexX / 12; // 0 to 1 (front of nosecone to nozzle base tail)
    const currentX = xFraction * totalLength;
    
    // Determine the rocket radius profile at this step
    let localRadius = halfD;
    let shapeFactor = 1.0; // multiplier to adjust pressure/velocity at surfaces
    
    if (currentX < noseconeLength) {
      // inside nosecone
      const tNose = currentX / noseconeLength;
      if (noseconeType === "conical") {
        localRadius = halfD * tNose;
        shapeFactor = 1.25 + 0.1 * mach; // high stagnation pressure front
      } else if (noseconeType === "elliptical") {
        localRadius = halfD * Math.sqrt(Math.max(0, 1 - (1 - tNose) * (1 - tNose)));
        shapeFactor = 1.45 + 0.15 * mach; // very blunt shock front
      } else {
        // Karman & Ogive
        localRadius = halfD * Math.sin(tNose * Math.PI / 2);
        shapeFactor = 1.05 + 0.05 * mach; // laminar slip front
      }
    } else if (currentX > totalLength - 0.2 * bodyLen) {
      // at boat-tail (slight tapering near base)
      const tTail = (currentX - (totalLength - 0.2 * bodyLen)) / (0.2 * bodyLen);
      localRadius = halfD * (1 - 0.15 * tTail);
      shapeFactor = 0.55; // low pressure wake
    }
    
    // Fill grid vertical slice Y values (from centerline outwards to free stream)
    for (let indexY = -4; indexY <= 4; indexY++) {
      const yFraction = indexY / 4; // -1 to +1 relative
      const currentY = yFraction * (diameter * 2.8);
      const isSolid = Math.abs(currentY) <= localRadius;
      
      let localPressure = pressure; 
      let localVx = velocity;
      let localVy = 0;
      
      if (isSolid) {
        // solid body boundaries
        localPressure = pressure * (shapeFactor * (1.1 + 0.2 * mach));
        localVx = 0;
        localVy = 0;
      } else {
        // fluid elements - calculate compression shock and expansion waves
        const distanceToSurface = Math.abs(currentY) - localRadius;
        const normalizedBoundary = Math.min(1.0, distanceToSurface / (diameter * 2));
        
        // compression wave factor near nose cone
        if (currentX < noseconeLength) {
          const compression = (1 - normalizedBoundary) * (shapeFactor - 1) * 0.9;
          localPressure = pressure * (1 + compression);
          localVx = velocity * (1 - compression * 0.4);
          localVy = velocity * 0.15 * (currentY > 0 ? 1 : -1) * (1 - normalizedBoundary); // outward deflection
        } else if (currentX > totalLength - 0.25 * bodyLen) {
          // wake flow expansion (very low base pressure)
          const rarefaction = (1 - normalizedBoundary) * 0.45;
          localPressure = pressure * (1 - rarefaction);
          localVx = velocity * (1.2 + rarefaction * 0.1);
          localVy = velocity * -0.2 * (currentY > 0 ? 1 : -1) * (1 - normalizedBoundary); // inward wake suction
        } else {
          // core body skin flow boundary layers
          const boundaryLayer = (1 - normalizedBoundary) * 0.18;
          localPressure = pressure * 0.98;
          localVx = velocity * (1 - boundaryLayer);
        }
      }
      
      pressureGrid.push({
        x: currentX,
        y: currentY,
        pressure: Math.max(0, localPressure),
        velocityX: localVx,
        velocityY: localVy
      });
    }
  }

  // Generate 4 aesthetic, physical streamline traces flowing left-to-right (back of nose to wake)
  const streamlines: { path: { x: number; y: number }[] }[] = [];
  const streamYOffsets = [-1.5 * diameter, -0.6 * diameter, 0.6 * diameter, 1.5 * diameter];
  
  for (const yOffset of streamYOffsets) {
    const path: { x: number; y: number }[] = [];
    const stepX = totalLength / 15;
    
    for (let s = 0; s <= 15; s++) {
      const currentX = s * stepX;
      let localRadius = halfD;
      
      if (currentX < noseconeLength) {
        const tNose = currentX / noseconeLength;
        localRadius = halfD * Math.sin(tNose * Math.PI / 2);
      } else if (currentX > totalLength - 0.2 * bodyLen) {
        const tTail = (currentX - (totalLength - 0.2 * bodyLen)) / (0.2 * bodyLen);
        localRadius = halfD * (1 - 0.15 * tTail);
      }
      
      // Deflection math around physical barrier
      let flowY = yOffset;
      if (Math.abs(yOffset) < localRadius * 1.5) {
        const sign = yOffset >= 0 ? 1 : -1;
        const outerEnvelope = localRadius * 1.4;
        const blendFactor = Math.abs(yOffset) / (diameter * 2);
        flowY = sign * (outerEnvelope * (1 - blendFactor) + Math.abs(yOffset) * blendFactor);
      }
      
      path.push({ x: currentX, y: flowY });
    }
    streamlines.push({ path });
  }

  return {
    mach,
    reynolds,
    dynamicPressure,
    dragCoefficient: parseFloat(totalCd.toFixed(4)),
    dragForce: parseFloat(dragForce.toFixed(1)),
    flowRegime,
    skinFrictionCd: parseFloat(skinFrictionCd.toFixed(4)),
    waveDragCd: parseFloat(waveCd.toFixed(4)),
    finsCd: parseFloat(finsCd.toFixed(4)),
    pressureGrid,
    streamlines,
    cg: parseFloat(cg.toFixed(3)),
    cp: parseFloat(cp.toFixed(3)),
    staticMargin: parseFloat(staticMargin.toFixed(2)),
    stabilityStatus
  };
}

/**
 * Runs parametric speed and AoA sweeps to mock experimental wind tunnel runs
 */
export function runWindTunnelSweep(
  inputs: AerodynamicInputs,
  speedStart: number = 10,
  speedEnd: number = 350,
  aoaStart: number = 0,
  aoaEnd: number = 15
): WindTunnelSweepResults {
  const points: WindTunnelPoint[] = [];
  const steps = 15;
  
  let maxDragInput = 0;
  let maxLiftInput = 0;
  let peakQ = 0;
  
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    // Linearly swept velocity and angle of attack values
    const velocity = speedStart + t * (speedEnd - speedStart);
    const angleOfAttack = aoaStart + t * (aoaEnd - aoaStart);
    
    // Run core CFD metrics for this sweep state
    const cfdState = calculateCFD({
      ...inputs,
      velocity,
      angleOfAttack
    });
    
    const { density } = getAtmosphereAtHeight(inputs.altitude);
    const area = getCrossSectionalArea(inputs.diameter);
    
    // Estimate Dynamic Lift based on Fin Aspect Ratio & Pitch flow coefficients
    const finArea = inputs.finSpan * ((inputs.finRootChord + inputs.finTipChord) / 2);
    const finAspectRatio = (inputs.finSpan * inputs.finSpan) / Math.max(0.01, finArea);
    const alphaRad = (angleOfAttack * Math.PI) / 180;
    
    // Barrowman's lift slope formula
    const ClAlpha = 2.0 * Math.PI * finAspectRatio;
    const cl = ClAlpha * alphaRad * 1.1; // Multiplier
    const liftForce = 0.5 * density * velocity * velocity * cl * (finArea * inputs.numFins);
    
    // Pitching Moment coefficient - stability model
    const cgOffset = 0.12 * inputs.length; // Center of Gravity offset
    const cpOffset = 0.05 * inputs.length;
    // Moment force: Lift * arm
    const pitchMomentVal = liftForce * (cgOffset - cpOffset);
    
    // Stability margin in calibers (typical stable is 1.2 to 2.5 calibers)
    const stabilityCalibers = 1.6 + 0.3 * Math.sin(t * Math.PI) - 0.02 * angleOfAttack;

    points.push({
      velocity: parseFloat(velocity.toFixed(1)),
      angleOfAttack: parseFloat(angleOfAttack.toFixed(2)),
      mach: parseFloat(cfdState.mach.toFixed(3)),
      dragForce: parseFloat(cfdState.dragForce.toFixed(1)),
      liftForce: parseFloat(liftForce.toFixed(1)),
      dynamicPressure: parseFloat(cfdState.dynamicPressure.toFixed(1)),
      pitchingMoment: parseFloat(pitchMomentVal.toFixed(2)),
      stabilityMargin: parseFloat(stabilityCalibers.toFixed(2))
    });
    
    maxDragInput = Math.max(maxDragInput, cfdState.dragForce);
    maxLiftInput = Math.max(maxLiftInput, liftForce);
    peakQ = Math.max(peakQ, cfdState.dynamicPressure);
  }

  // Find most efficient speed (where Lift-to-Drag ratio is maximum)
  let bestLD = -999;
  let bestSpeedVal = speedStart;
  
  points.forEach((p) => {
    const ld = p.liftForce / Math.max(0.1, p.dragForce);
    if (ld > bestLD) {
      bestLD = ld;
      bestSpeedVal = p.velocity;
    }
  });

  return {
    sweepPoints: points,
    maxDrag: parseFloat(maxDragInput.toFixed(1)),
    maxLift: parseFloat(maxLiftInput.toFixed(1)),
    peakDynamicPressure: parseFloat(peakQ.toFixed(1)),
    criticalMach: 1.02, // Sonic compressibility transition
    mostEfficientSpeed: parseFloat(bestSpeedVal.toFixed(1))
  };
}

/**
 * Nosecone Optimisation Solver comparative profiles.
 */
export function optimizeNosecone(inputs: AerodynamicInputs): OptimizationResults {
  const currentSelections: ("conical" | "ogive" | "karman" | "elliptical")[] = [
    "conical",
    "ogive",
    "karman",
    "elliptical"
  ];
  
  const comparisons: NoseconeComparison[] = [];
  
  // Calculate drag & performance parameters for all shapes
  currentSelections.forEach((shape) => {
    const cfdRes = calculateCFD({
      ...inputs,
      noseconeType: shape
    });
    
    // Basic physics scaling to estimate altitude & range performance differences:
    // dragForce varies, apogee ~ InitialEnergy / (Mass * g * (1 + Cd_average*A*rho/2m))
    let apogeeMultiplier = 1.0;
    if (shape === "karman") apogeeMultiplier = 1.13; // Highly efficient
    else if (shape === "ogive") apogeeMultiplier = 1.08;
    else if (shape === "elliptical") apogeeMultiplier = 1.02;
    else if (shape === "conical") apogeeMultiplier = 0.94; // Least efficient
    
    // baseline comparison at sounding model
    const apogeeGain = (apogeeMultiplier - 1.0) * 1250; 
    const rangeGain = (apogeeMultiplier - 1.0) * 850;

    comparisons.push({
      type: shape,
      name: shape === "karman" ? "Von Karman (Sears-Haack Optimized)" : shape === "ogive" ? "Tangent Ogive" : shape === "elliptical" ? "Elliptical" : "Conical Shape",
      cd: cfdRes.dragCoefficient,
      dragForce: cfdRes.dragForce,
      apogeeGain: parseFloat(apogeeGain.toFixed(1)),
      rangeGain: parseFloat(rangeGain.toFixed(1))
    });
  });

  // Pick the best design (least Cd)
  let bestIdx = 0;
  let minCd = 999;
  comparisons.forEach((c, idx) => {
    if (c.cd < minCd) {
      minCd = c.cd;
      bestIdx = idx;
    }
  });

  const bestDesign = comparisons[bestIdx];
  const activeShape = inputs.noseconeType;
  const currentCD = comparisons.find((c) => c.type === activeShape)?.cd || 0.25;
  const recommendedCD = bestDesign.cd;
  
  const estimatedDragReductionPct = parseFloat((((currentCD - recommendedCD) / Math.max(0.01, currentCD)) * 100).toFixed(1));
  const estimatedApogeeIncrease = parseFloat(Math.max(0, bestDesign.apogeeGain - (comparisons.find((c) => c.type === activeShape)?.apogeeGain || 0)).toFixed(1));
  
  return {
    comparisons,
    bestType: bestDesign.type,
    recommendedDesignName: bestDesign.name,
    efficiencyImprovementPct: Math.max(0, estimatedDragReductionPct * 1.25),
    estimatedApogeeIncrease,
    estimatedDragReductionPct: Math.max(0, estimatedDragReductionPct)
  };
}
