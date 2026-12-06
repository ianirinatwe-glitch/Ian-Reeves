/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useMemo, useRef } from "react";
import { Sliders, Activity, Waves } from "lucide-react";
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Line } from "recharts";
import { AerodynamicInputs, calculateCFD } from "../simulation/aerodynamics.ts";
import ThreeDRocketVis from "./ThreeDRocketVis.tsx";
import { SpatialGlassCard } from "./LiquidGlass";

interface CFDAnalysisProps {
  aeroInputs: AerodynamicInputs;
  onAeroChange: (updated: AerodynamicInputs) => void;
}

export default function CFDAnalysis({ aeroInputs, onAeroChange }: CFDAnalysisProps) {
  const solverResult = useMemo(() => calculateCFD(aeroInputs), [aeroInputs]);
  const particleOffsetRef = useRef<number>(0);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  // Update a single CFD input
  const updateInputVal = (key: keyof AerodynamicInputs, value: any) => {
    onAeroChange({
      ...aeroInputs,
      [key]: value
    });
  };

  // Build chart dataset for Pressure and velocity distributions along the X-axis
  const totalLength = aeroInputs.noseconeLength + aeroInputs.length;
  const numSteps = 15;
  const distributionsData = [];

  for (let idx = 0; idx <= numSteps; idx++) {
    const fraction = idx / numSteps;
    const currentX = fraction * totalLength;
    
    // Simulate aerodynamic surface pressure coefficients (Cp) and boundary velocity multiplier (V/V_inf)
    let pCoeff = 0.0;
    let vRatio = 1.0;
    
    if (currentX < aeroInputs.noseconeLength) {
      // nosecone: high compression front pressure, dropping rapidly as it meets the body
      const t = currentX / aeroInputs.noseconeLength;
      pCoeff = aeroInputs.noseconeType === "conical" ? 0.8 * (1 - t * t) : 0.6 * (1 - t * t * t);
      vRatio = 0.4 + 0.6 * t; // stagnation speed up
    } else if (currentX > totalLength - 0.25 * aeroInputs.length) {
      // nozzle/boat-tail: expansion suction, wake cavitation pressure drops below freestream
      const t = (currentX - (totalLength - 0.25 * aeroInputs.length)) / (0.25 * aeroInputs.length);
      pCoeff = -0.32 * (1 - t) - 0.15; // base suction coeff
      vRatio = 1.15 - 0.25 * t; // wake deceleration
    } else {
      // body tube skin: near uniform pressure, minor friction displacement
      pCoeff = -0.05 + 0.03 * Math.sin(fraction * Math.PI * 4);
      vRatio = 0.98;
    }

    // Adapt by flight speed Mach
    const machScaling = solverResult.mach >= 1.0 ? 1.0 + 0.3 * (solverResult.mach - 1.0) : 1.0;
    pCoeff = pCoeff * machScaling;

    distributionsData.push({
      station: `${currentX.toFixed(2)}m`,
      stationVal: currentX,
      pressureCoeff: parseFloat(pCoeff.toFixed(3)),
      velocityRatio: parseFloat(vRatio.toFixed(3))
    });
  }

  // Draw 2D flow vectors and contours on physical canvas inside a self-contained RAF loop
  // (avoids re-rendering Recharts and WebGL 3D Viewport 60 times/sec)
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const prefersReducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    let animId = 0;

    const drawFrame = () => {
      const cw = canvas.width;
      const ch = canvas.height;
      ctx.clearRect(0, 0, cw, ch);

      const marginL = 50;
      const scaleX = (cw - 100) / totalLength;
      const centerY = ch / 2;
      const scaleY = 38 / aeroInputs.diameter;

      // 1. Dynamic background shock waves under transonic/supersonic regimes
      if (solverResult.mach > 0.85) {
        const shockAngle = solverResult.mach > 1.2 ? Math.asin(1 / solverResult.mach) : Math.PI / 2;
        ctx.strokeStyle = `rgba(248, 81, 73, ${0.15 + (solverResult.mach - 0.8) * 0.15})`;
        ctx.lineWidth = 4;

        ctx.beginPath();
        ctx.moveTo(marginL, centerY);
        ctx.lineTo(marginL + Math.cos(shockAngle) * 350, centerY - Math.sin(shockAngle) * 150);
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(marginL, centerY);
        ctx.lineTo(marginL + Math.cos(shockAngle) * 350, centerY + Math.sin(shockAngle) * 150);
        ctx.stroke();
      }

      // 2. Pressure gradient background contours
      const contourPoints = solverResult.pressureGrid;
      contourPoints.forEach((p) => {
        const scrX = marginL + p.x * scaleX;
        const scrY = centerY + p.y * scaleY;

        const pRatio = p.pressure / 101325;
        let red = 20;
        let orange = 26;
        let blue = 90;
        let opacity = 0.28;

        if (pRatio > 1.1) {
          red = Math.round(180 + (pRatio - 1.1) * 200);
          orange = Math.round(40 + (pRatio - 1.1) * 30);
          blue = 40;
          opacity = 0.38;
        } else if (pRatio < 0.9) {
          red = 110;
          orange = 35;
          blue = 200;
          opacity = 0.25;
        }

        ctx.fillStyle = `rgba(${Math.min(255, red)}, ${Math.min(255, orange)}, ${Math.min(255, blue)}, ${opacity})`;
        ctx.fillRect(Math.round(scrX - 10), Math.round(scrY - 14), 21, 29);
      });

      // 3. Solid Rocket Profile Outer boundaries
      ctx.fillStyle = "rgba(255, 255, 255, 0.04)";
      ctx.strokeStyle = "rgba(255, 255, 255, 0.5)";
      ctx.lineWidth = 1.8;
      ctx.beginPath();

      const noseSteps = 15;
      ctx.moveTo(marginL, centerY);
      for (let i = 0; i <= noseSteps; i++) {
        const t = i / noseSteps;
        const x = t * aeroInputs.noseconeLength;
        let r = aeroInputs.diameter / 2;

        if (aeroInputs.noseconeType === "conical") {
          r = (aeroInputs.diameter / 2) * t;
        } else if (aeroInputs.noseconeType === "elliptical") {
          r = (aeroInputs.diameter / 2) * Math.sqrt(Math.max(0, 1 - (1 - t) * (1 - t)));
        } else if (aeroInputs.noseconeType === "karman") {
          const theta = Math.acos(1 - 2 * t);
          r = (aeroInputs.diameter / 2) * Math.sqrt(Math.max(0, (theta - Math.sin(2 * theta) / 2) / Math.PI));
        } else {
          r = (aeroInputs.diameter / 2) * Math.sin((t * Math.PI) / 2);
        }
        ctx.lineTo(marginL + x * scaleX, centerY - r * scaleY);
      }

      const bodyStartX = aeroInputs.noseconeLength;
      const bodyEndX = bodyStartX + aeroInputs.length;
      const bodyR = aeroInputs.diameter / 2;
      ctx.lineTo(marginL + bodyEndX * scaleX, centerY - bodyR * scaleY);

      const baseR = bodyR * 0.85;
      ctx.lineTo(marginL + bodyEndX * scaleX, centerY - baseR * scaleY);
      ctx.lineTo(marginL + bodyEndX * scaleX, centerY + baseR * scaleY);
      ctx.lineTo(marginL + bodyEndX * scaleX, centerY + bodyR * scaleY);
      ctx.lineTo(marginL + bodyStartX * scaleX, centerY + bodyR * scaleY);

      for (let i = noseSteps; i >= 0; i--) {
        const t = i / noseSteps;
        const x = t * aeroInputs.noseconeLength;
        let r = aeroInputs.diameter / 2;

        if (aeroInputs.noseconeType === "conical") {
          r = (aeroInputs.diameter / 2) * t;
        } else if (aeroInputs.noseconeType === "elliptical") {
          r = (aeroInputs.diameter / 2) * Math.sqrt(Math.max(0, 1 - (1 - t) * (1 - t)));
        } else if (aeroInputs.noseconeType === "karman") {
          const theta = Math.acos(1 - 2 * t);
          r = (aeroInputs.diameter / 2) * Math.sqrt(Math.max(0, (theta - Math.sin(2 * theta) / 2) / Math.PI));
        } else {
          r = (aeroInputs.diameter / 2) * Math.sin((t * Math.PI) / 2);
        }
        ctx.lineTo(marginL + x * scaleX, centerY + r * scaleY);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Draw Fins in 2D
      ctx.fillStyle = "rgba(125, 211, 252, 0.35)";
      ctx.strokeStyle = "rgba(125, 211, 252, 0.9)";
      ctx.lineWidth = 1.5;
      const finXStart = marginL + (bodyEndX - aeroInputs.finRootChord) * scaleX;
      const finXEnd = marginL + bodyEndX * scaleX;
      const finYUpperStart = centerY - bodyR * scaleY;
      const finYUpperExt = centerY - (bodyR + aeroInputs.finSpan) * scaleY;
      const finYLowerStart = centerY + bodyR * scaleY;
      const finYLowerExt = centerY + (bodyR + aeroInputs.finSpan) * scaleY;

      ctx.beginPath();
      ctx.moveTo(finXStart, finYUpperStart);
      ctx.lineTo(finXStart + (aeroInputs.finRootChord - aeroInputs.finTipChord) * scaleX, finYUpperExt);
      ctx.lineTo(finXEnd, finYUpperExt);
      ctx.lineTo(finXEnd, finYUpperStart);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(finXStart, finYLowerStart);
      ctx.lineTo(finXStart + (aeroInputs.finRootChord - aeroInputs.finTipChord) * scaleX, finYLowerExt);
      ctx.lineTo(finXEnd, finYLowerExt);
      ctx.lineTo(finXEnd, finYLowerStart);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // 4. Moving micro-particle streamlines
      ctx.fillStyle = "rgba(125, 211, 252, 0.85)";
      const numRows = 6;
      for (let r = 0; r < numRows; r++) {
        const baselineY = -1.8 * aeroInputs.diameter + (r / (numRows - 1)) * (3.6 * aeroInputs.diameter);

        for (let pIdx = 0; pIdx < 8; pIdx++) {
          const baseXPct = pIdx / 8 + particleOffsetRef.current / 100;
          const cycleXPct = baseXPct > 1.0 ? baseXPct - 1.0 : baseXPct;
          const currentX = cycleXPct * (totalLength * 1.5);

          let localR = bodyR;
          if (currentX < aeroInputs.noseconeLength) {
            const tN = currentX / aeroInputs.noseconeLength;
            localR = bodyR * tN;
          } else if (currentX > totalLength - 0.25 * aeroInputs.length) {
            const tT = (currentX - (totalLength - 0.25 * aeroInputs.length)) / (0.25 * aeroInputs.length);
            localR = bodyR * (1 - 0.15 * tT);
          }

          let ptY = baselineY;
          if (Math.abs(baselineY) < localR * 2.5) {
            const direction = baselineY >= 0 ? 1 : -1;
            const offsetEdge = localR * 1.45;
            const blendFactor = Math.abs(baselineY) / (aeroInputs.diameter * 2.5);
            ptY = direction * (offsetEdge * (1 - blendFactor) + Math.abs(baselineY) * blendFactor);
          }

          const canvX = marginL + currentX * scaleX;
          const canvY = centerY + ptY * scaleY;

          if (canvX >= 0 && canvX <= cw && Math.abs(ptY) > localR * 0.95) {
            ctx.beginPath();
            ctx.arc(canvX, canvY, 2, 0, 2 * Math.PI);
            ctx.fill();
          }
        }
      }

      if (!prefersReducedMotion) {
        particleOffsetRef.current = (particleOffsetRef.current + 0.9) % 100;
        animId = requestAnimationFrame(drawFrame);
      }
    };

    drawFrame();
    return () => {
      if (animId) cancelAnimationFrame(animId);
    };
  }, [aeroInputs, solverResult, totalLength]);

  return (
    <div className="space-y-6">
      
      {/* 2D CFD Solver Canvas Panel */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        
        {/* Left column: Parameters control deck */}
        <div className="lg:col-span-4 liquid-glass-primary p-5 relative">
          <h3 className="text-xs font-mono font-bold uppercase text-text-bright border-b border-white/10 pb-2.5 mb-4 flex items-center">
            <Sliders className="w-4 h-4 text-accent-blue mr-1.5" />
            CFD Flow Parameters
          </h3>

          <div className="space-y-4 font-mono text-xs tabular-nums">
            
            {/* Nosecone type selectors */}
            <div className="space-y-1">
              <label className="text-text-dim text-[10px] uppercase font-bold tracking-wider">Nosecone Geometry Profile</label>
              <select
                value={aeroInputs.noseconeType}
                onChange={(e) => updateInputVal("noseconeType", e.target.value)}
                className="glass-input w-full h-8 px-2 text-xs"
              >
                <option value="conical">Conical (Sharp Angle Peak)</option>
                <option value="ogive">Tangent Ogive (Standard Curved)</option>
                <option value="karman">Von Karman (Minimum Supersonic Drag)</option>
                <option value="elliptical">Elliptical (Blunt Subsonic Bow)</option>
              </select>
            </div>

            {/* Nosecone length */}
            <div className="space-y-1">
              <div className="flex justify-between">
                <label className="text-text-dim text-[10px] uppercase font-bold">Nosecone Length</label>
                <span className="text-text-bright font-bold">{aeroInputs.noseconeLength} m</span>
              </div>
              <input
                type="range"
                min="0.2"
                max="1.5"
                step="0.05"
                value={aeroInputs.noseconeLength}
                onChange={(e) => updateInputVal("noseconeLength", parseFloat(e.target.value))}
                className="w-full accent-accent-blue bg-white/5 h-1.5 rounded-lg"
              />
            </div>

            {/* Cylinder length */}
            <div className="space-y-1">
              <div className="flex justify-between">
                <label className="text-text-dim text-[10px] uppercase font-bold">Body Tube Length</label>
                <span className="text-text-bright font-bold">{aeroInputs.length} m</span>
              </div>
              <input
                type="range"
                min="0.5"
                max="4.0"
                step="0.1"
                value={aeroInputs.length}
                onChange={(e) => updateInputVal("length", parseFloat(e.target.value))}
                className="w-full accent-accent-blue bg-white/5 h-1.5 rounded-lg"
              />
            </div>

            {/* Fin span */}
            <div className="space-y-1">
              <div className="flex justify-between">
                <label className="text-text-dim text-[10px] uppercase font-bold">Fin Radial Span</label>
                <span className="text-text-bright font-bold">{aeroInputs.finSpan} m</span>
              </div>
              <input
                type="range"
                min="0.05"
                max="0.8"
                step="0.02"
                value={aeroInputs.finSpan}
                onChange={(e) => updateInputVal("finSpan", parseFloat(e.target.value))}
                className="w-full accent-accent-blue bg-white/5 h-1.5 rounded-lg"
              />
            </div>

            {/* Fin root chord and tip chord */}
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <label className="text-text-dim text-[10px] uppercase font-bold">Fin Root</label>
                <input
                  type="number"
                  step="0.05"
                  min="0.05"
                  max="1.0"
                  value={aeroInputs.finRootChord}
                  onChange={(e) => updateInputVal("finRootChord", parseFloat(e.target.value) || 0.1)}
                  className="glass-input w-full h-7 px-2 font-mono"
                />
              </div>
              <div className="space-y-1">
                <label className="text-text-dim text-[10px] uppercase font-bold">Fin Tip</label>
                <input
                  type="number"
                  step="0.05"
                  min="0.01"
                  max="0.8"
                  value={aeroInputs.finTipChord}
                  onChange={(e) => updateInputVal("finTipChord", parseFloat(e.target.value) || 0.05)}
                  className="glass-input w-full h-7 px-2 font-mono"
                />
              </div>
            </div>

            {/* Number of fins and angle of attack */}
            <div className="grid grid-cols-2 gap-2 pt-2">
              <div className="space-y-1">
                <label className="text-text-dim text-[10px] uppercase font-bold">Fin Count</label>
                <select
                  value={aeroInputs.numFins}
                  onChange={(e) => updateInputVal("numFins", parseInt(e.target.value) || 3)}
                  className="glass-input w-full h-7 px-2"
                >
                  <option value="3">3 Fins (Tri)</option>
                  <option value="4">4 Fins (Quad)</option>
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-text-dim text-[10px] uppercase font-bold">Baseline AoA</label>
                <input
                  type="number"
                  step="0.5"
                  min="0"
                  max="15"
                  value={aeroInputs.angleOfAttack}
                  onChange={(e) => updateInputVal("angleOfAttack", parseFloat(e.target.value) || 0)}
                  className="glass-input w-full h-7 px-2"
                />
              </div>
            </div>

            {/* Velocity and Altitude */}
            <div className="space-y-1 pt-2">
              <div className="flex justify-between">
                <label className="text-text-dim text-[10px] uppercase font-bold">Airspeed (V)</label>
                <span className="text-text-bright font-bold">{aeroInputs.velocity} m/s</span>
              </div>
              <input
                type="range"
                min="10"
                max="450"
                step="10"
                value={aeroInputs.velocity}
                onChange={(e) => updateInputVal("velocity", parseInt(e.target.value))}
                className="w-full accent-accent-blue bg-white/5 h-1.5 rounded-lg"
              />
            </div>

            <div className="space-y-1">
              <div className="flex justify-between">
                <label className="text-text-dim text-[10px] uppercase font-bold">Air Density Altitude</label>
                <span className="text-text-bright font-bold">{aeroInputs.altitude.toLocaleString()} m</span>
              </div>
              <input
                type="range"
                min="0"
                max="15000"
                step="250"
                value={aeroInputs.altitude}
                onChange={(e) => updateInputVal("altitude", parseInt(e.target.value))}
                className="w-full accent-accent-blue bg-white/5 h-1.5 rounded-lg"
              />
            </div>

          </div>
        </div>

        {/* Right column: Flow streamlines physical canvas visualizer */}
        <div className="lg:col-span-8 flex flex-col space-y-4">
          
          {/* Main Solver Mesh Frame */}
          <div className="liquid-glass-primary p-4 relative flex-1 flex flex-col justify-between">
            <div className="flex items-center justify-between mb-3">
              <h4 className="text-xs font-mono font-bold text-text-bright flex items-center gap-1.5">
                <Waves className="w-4 h-4 text-accent-blue" />
                2D Symmetric CFD Airflow Vector Plots
              </h4>
              
              {/* Regime classification badge */}
              <span className={`text-[10px] font-mono font-bold px-2.5 py-0.5 rounded-md uppercase border tabular-nums ${
                solverResult.flowRegime === "Supersonic" ? "bg-accent-danger/10 border-accent-danger/40 text-accent-danger" :
                solverResult.flowRegime === "Transonic" ? "bg-accent-warning/10 border-accent-warning/40 text-accent-warning" :
                "bg-accent-success/10 border-accent-success/40 text-accent-success"
              }`}>
                {solverResult.flowRegime} Flow (M = {solverResult.mach.toFixed(2)})
              </span>
            </div>

            <div className="relative w-full overflow-hidden bg-black/45 border border-white/10 rounded-xl flex justify-center items-center h-[230px]">
              <canvas
                ref={canvasRef}
                width={500}
                height={210}
                className="w-full h-full max-w-[500px] max-h-[210px] cursor-crosshair"
              />
              <div className="absolute top-2.5 right-2.5 liquid-glass-dark px-2.5 py-1 rounded-md text-[9px] font-mono text-text-dim">
                GRID MESH: 2D SLIP FLOW
              </div>
            </div>

            {/* Aerodynamic statistics output metrics grid */}
            <div className="grid grid-cols-2 md:grid-cols-5 gap-3 mt-4 text-center font-mono text-xs tabular-nums">
              <SpatialGlassCard variant="dark" tiltStrength={1.5} className="p-2.5 rounded-xl">
                <span className="text-text-dim text-[9px] block uppercase font-bold">Base Cd</span>
                <span className="text-accent-blue text-sm font-black p-0.5 block">{solverResult.dragCoefficient}</span>
              </SpatialGlassCard>
              <SpatialGlassCard variant="dark" tiltStrength={1.5} className="p-2.5 rounded-xl">
                <span className="text-text-dim text-[9px] block uppercase font-bold">Dynamic Pres. (q)</span>
                <span className="text-text-bright text-xs font-bold p-0.5 block">{Math.round(solverResult.dynamicPressure).toLocaleString()} Pa</span>
              </SpatialGlassCard>
              <SpatialGlassCard variant="dark" tiltStrength={1.5} className="p-2.5 rounded-xl">
                <span className="text-text-dim text-[9px] block uppercase font-bold">Drag Force (Fd)</span>
                <span className="text-text-bright text-xs font-bold p-0.5 block">{Math.round(solverResult.dragForce).toLocaleString()} N</span>
              </SpatialGlassCard>
              <SpatialGlassCard variant="dark" tiltStrength={1.5} className="p-2.5 rounded-xl col-span-2 md:col-span-2 text-left px-3">
                <span className="text-text-dim text-[9px] block uppercase font-bold">Prandtl Boundary Layers</span>
                <div className="flex justify-between text-[10px] text-text-dim/85 mt-1">
                  <span>Skin Cd: <strong className="text-text-bright">{solverResult.skinFrictionCd}</strong></span>
                  <span>Wave Cd: <strong className="text-text-bright">{solverResult.waveDragCd}</strong></span>
                  <span>Fins Cd: <strong className="text-text-bright">{solverResult.finsCd}</strong></span>
                </div>
              </SpatialGlassCard>
            </div>

          </div>
        </div>

      </div>

      {/* Aerodynamic Plots, CFD surface curves & 3D mesh model */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        
        {/* Surface drag pressure distributions plots */}
        <div className="liquid-glass-primary p-5 relative">
          <h4 className="text-xs font-mono font-bold text-text-bright mb-4 flex items-center gap-1.5 uppercase">
            <Activity className="w-4 h-4 text-accent-blue" />
            Cp Surface Pressure Distribution Station
          </h4>
          
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={distributionsData}>
                <defs>
                  <linearGradient id="colorCp" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#58A6FF" stopOpacity={0.3}/>
                    <stop offset="95%" stopColor="#58A6FF" stopOpacity={0.0}/>
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#21262d" />
                <XAxis dataKey="station" stroke="#8b949e" fontSize={10} fontStyle="italic" />
                <YAxis stroke="#8b949e" fontSize={10} />
                <Tooltip
                  contentStyle={{ backgroundColor: "#161b22", borderColor: "#30363d", borderRadius: "6px" }}
                  labelClassName="font-mono text-[10px] text-text-dim"
                  itemStyle={{ fontFamily: "monospace", fontSize: "11px" }}
                />
                <Area type="monotone" dataKey="pressureCoeff" stroke="#58A6FF" strokeWidth={1.5} fillOpacity={1} fill="url(#colorCp)" name="Cp Pressure Coefficient" />
                <Line type="monotone" dataKey="velocityRatio" stroke="#3FB950" strokeWidth={1.5} dot={false} name="Boundary Velocity ratio" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* 3D Wireframe projection component */}
        <ThreeDRocketVis aeroInputs={aeroInputs} />

      </div>

    </div>
  );
}
