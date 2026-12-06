/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { RocketParameters, SimulationResult, TelemetryPoint, FlightSummary, ThrustCurvePoint } from "./types";
import { getDensity, getSpeedOfSound } from "./atmosphere";
import { getCrossSectionalArea, getDragCoefficient, getDragForce } from "./drag";
import { getInstantaneousThrust, getMassFlowRate } from "./propulsion";
import { getWindVelocity, getRelativeVelocity } from "./wind";

/**
 * Runs a complete 2D rocket flight trajectory simulation.
 * Uses Euler-Cromer numerical integration.
 *
 * @param params Rocket design and environmental parameters
 * @param thrustCurve Optional custom interpolated thrust curve
 * @param useWaveDrag Optional wave-drag corrected coefficient parameter
 * @param customTimeStep Simulation step delta-time (defaults to 0.05 seconds)
 * @returns Fully populated SimulationResult
 */
export function runSimulation(
  params: RocketParameters,
  thrustCurve?: ThrustCurvePoint[],
  useWaveDrag: boolean = true,
  customTimeStep: number = 0.05
): SimulationResult {
  const dt = customTimeStep;
  const maxSimulationTime = 1200; // Cap at 20 minutes to prevent infinite loops
  const telemetry: TelemetryPoint[] = [];

  // Initial State Conditions
  let t = 0;
  let x = 0;
  let y = 0;
  let vx = 0;
  let vy = 0;
  let ax = 0;
  let ay = 0;

  let propellantMass = params.propellantMass;
  const launchAngleRad = (params.launchAngle * Math.PI) / 180;
  const crossSectionArea = getCrossSectionalArea(params.diameter);

  // Resolution of wind vector
  const { windX, windY } = getWindVelocity(params.windSpeed, params.windDirection);

  // Diagnostics and metrics
  let maxAltitude = 0;
  let apogeeTime = 0;
  let maxVelocity = 0;
  let maxAcceleration = 0;
  let maxMach = 0;
  let burnoutAltitude = 0;
  let burnoutVelocity = 0;
  let isBurnoutRecorded = false;
  let hasImpacted = false;

  const R_EARTH = 6371000; // Earth radius in meters

  // Rail constraint state
  const railLength = params.railLength || 5.0; // Assume 5 meter rail if unprovided

  // Main integration loop
  while (t <= maxSimulationTime) {
    const totalMass = params.dryMass + propellantMass;

    // 1. Environmental models
    const density = getDensity(y);
    const speedOfSound = getSpeedOfSound(y);

    // 2. Air relative motion and airspeed
    const { relVx, relVy, relSpeed } = getRelativeVelocity(vx, vy, windX, windY);
    const soundSpeedRatio = Math.sqrt(vx * vx + vy * vy) / speedOfSound;
    if (soundSpeedRatio > maxMach) {
      maxMach = soundSpeedRatio;
    }

    const currentCd = getDragCoefficient(params.dragCoefficient, soundSpeedRatio, useWaveDrag);

    // 3. Propulsion model
    const rawThrust = getInstantaneousThrust(t, params.burnTime, params.thrust, thrustCurve);
    let activeThrust = 0;
    let massFlow = 0;

    if (propellantMass > 0 && rawThrust > 0) {
      activeThrust = rawThrust;
      massFlow = getMassFlowRate(activeThrust, params.exhaustVelocity);

      // Consume propellant
      const consumed = massFlow * dt;
      if (consumed >= propellantMass) {
        // Empty tank during this step
        const actionRatio = propellantMass / consumed;
        activeThrust *= actionRatio; // average thrust in this step
        propellantMass = 0;
      } else {
        propellantMass -= consumed;
      }
    } else {
      // Propellant spent or engine cutoff reached
      if (!isBurnoutRecorded && (propellantMass <= 0 || rawThrust === 0)) {
        burnoutAltitude = y;
        burnoutVelocity = Math.sqrt(vx * vx + vy * vy);
        isBurnoutRecorded = true;
      }
    }

    // 4. Gravity with altitude correction
    const g = 9.80665 * Math.pow(R_EARTH / (R_EARTH + y), 2);

    // 5. Drag calculation
    const dragForce = getDragForce(density, relSpeed, currentCd, crossSectionArea);

    // 6. 2D Vector Resolution (incorporating slide on Launch Rail)
    const distanceOnRail = Math.sqrt(x * x + y * y);
    const onRail = distanceOnRail < railLength && y >= 0;

    let thrustX = 0;
    let thrustY = 0;
    let dragForceX = 0;
    let dragForceY = 0;

    if (onRail) {
      // Thrust vector is locked strictly along the rail incline
      thrustX = activeThrust * Math.cos(launchAngleRad);
      thrustY = activeThrust * Math.sin(launchAngleRad);

      // Drag vector opposes relative speed, but rocket is physically locked to move on-rail.
      // So motion is 1D along the rail. Let's find relative air vector pointing opposing the motion.
      const railUx = Math.cos(launchAngleRad);
      const railUy = Math.sin(launchAngleRad);

      // Relative wind acts on the rocket. We project drag along the rail axis
      // Velocity of motion along the rail
      const speedAlongRail = vx * railUx + vy * railUy;
      // Relative wind flow along the rail axis
      const relativeWindAlongRail = speedAlongRail - (windX * railUx + windY * railUy);

      const dragAlongRail = 0.5 * density * Math.pow(relativeWindAlongRail, 2) * currentCd * crossSectionArea * Math.sign(relativeWindAlongRail);

      // Check if thrust is sufficient to overcome gravity + drag resting vectors
      const gravityAlongRail = totalMass * g * Math.sin(launchAngleRad);
      const netForceAlongRail = activeThrust - dragAlongRail - gravityAlongRail;

      if (speedAlongRail <= 0.001 && netForceAlongRail <= 0) {
        // Static friction / inertia holds rocket in place on pad
        ax = 0;
        ay = 0;
        vx = 0;
        vy = 0;
      } else {
        const accAlongRail = netForceAlongRail / totalMass;
        ax = accAlongRail * railUx;
        ay = accAlongRail * railUy;
      }
    } else {
      // Free Flight: Rocket is aerodynamically stable and points directly in direction of travel.
      // If speed is very small, defaults to pointing along the launch angle.
      const speed = Math.sqrt(vx * vx + vy * vy);
      let ux = Math.cos(launchAngleRad);
      let uy = Math.sin(launchAngleRad);

      if (speed > 0.1) {
        ux = vx / speed;
        uy = vy / speed;
      }

      thrustX = activeThrust * ux;
      thrustY = activeThrust * uy;

      // Drag opposes relative wind direction
      if (relSpeed > 1e-4) {
        dragForceX = -dragForce * (relVx / relSpeed);
        dragForceY = -dragForce * (relVy / relSpeed);
      } else {
        dragForceX = 0;
        dragForceY = 0;
      }

      // Net free forces
      const netFx = thrustX + dragForceX;
      const netFy = thrustY + dragForceY - totalMass * g;

      ax = netFx / totalMass;
      ay = netFy / totalMass;
    }

    // 7. Dynamic boundaries and recordings
    const currentSpeed = Math.sqrt(vx * vx + vy * vy);
    const currentAcc = Math.sqrt(ax * ax + ay * ay);

    if (currentSpeed > maxVelocity) maxVelocity = currentSpeed;
    if (currentAcc > maxAcceleration) maxAcceleration = currentAcc;

    // Record apogee
    if (y > maxAltitude) {
      maxAltitude = y;
      apogeeTime = t;
    }

    // Append standard logs
    telemetry.push({
      time: parseFloat(t.toFixed(3)),
      altitude: parseFloat(y.toFixed(2)),
      velocity: parseFloat(currentSpeed.toFixed(2)),
      velocityX: parseFloat(vx.toFixed(2)),
      velocityY: parseFloat(vy.toFixed(2)),
      acceleration: parseFloat(currentAcc.toFixed(2)),
      accelerationX: parseFloat(ax.toFixed(2)),
      accelerationY: parseFloat(ay.toFixed(2)),
      mass: parseFloat(totalMass.toFixed(2)),
      mach: parseFloat(soundSpeedRatio.toFixed(3)),
      downrange: parseFloat(x.toFixed(2)),
      thrust: parseFloat(activeThrust.toFixed(1)),
      density: parseFloat(density.toFixed(5)),
      dragForce: parseFloat(dragForce.toFixed(2)),
    });

    // 8. Integrate state (Euler-Cromer: V_new = V + A*dt; X_new = X + V_new*dt)
    vx += ax * dt;
    vy += ay * dt;
    x += vx * dt;
    y += vy * dt;
    t += dt;

    // Ground impact termination clause
    if (y < 0 && t > 0.1) {
      hasImpacted = true;
      // Interpolate impact point for beautiful graph clean ending
      t -= dt;
      y = 0;
      telemetry.push({
        time: parseFloat((t + dt).toFixed(3)),
        altitude: 0,
        velocity: 0,
        velocityX: 0,
        velocityY: 0,
        acceleration: 0,
        accelerationX: 0,
        accelerationY: 0,
        mass: parseFloat(totalMass.toFixed(2)),
        mach: 0,
        downrange: parseFloat(x.toFixed(2)),
        thrust: 0,
        density: parseFloat(getDensity(0).toFixed(5)),
        dragForce: 0,
      });
      break;
    }
  }

  // Fallback if simulation exceeds maximum duration
  const finalTime = telemetry.length > 0 ? telemetry[telemetry.length - 1].time : 0;
  const finalRange = telemetry.length > 0 ? telemetry[telemetry.length - 1].downrange : 0;

  const summary: FlightSummary = {
    maxAltitude: parseFloat(maxAltitude.toFixed(2)),
    apogeeTime: parseFloat(apogeeTime.toFixed(2)),
    maxVelocity: parseFloat(maxVelocity.toFixed(2)),
    maxAcceleration: parseFloat(maxAcceleration.toFixed(2)),
    maxMach: parseFloat(maxMach.toFixed(2)),
    flightDuration: parseFloat(finalTime.toFixed(2)),
    range: parseFloat(finalRange.toFixed(2)),
    burnoutAltitude: parseFloat(burnoutAltitude.toFixed(2)),
    burnoutVelocity: parseFloat(burnoutVelocity.toFixed(2)),
    hasImpacted,
  };

  return {
    telemetry,
    summary,
    params,
  };
}
