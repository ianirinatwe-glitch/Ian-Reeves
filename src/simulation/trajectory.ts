/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  RocketParameters,
  SimulationResult,
  SimulationOptions,
  TelemetryPoint,
  FlightSummary,
  ThrustCurvePoint,
} from "./types";
import { getDensity, getSpeedOfSound, getGravity } from "./atmosphere";
import { getCrossSectionalArea, getDragCoefficient, getDragForce } from "./drag";
import { getInstantaneousThrust, getMassFlowRate, getBurnEndTime, getTotalImpulse } from "./propulsion";
import { getWindVelocity } from "./wind";

/**
 * 2-D point-mass rocket flight solver.
 *
 * Model:
 *  - Fourth-order Runge-Kutta integration (fixed step, split at burnout).
 *  - ISA atmosphere (density, speed of sound) and altitude-dependent gravity.
 *  - Mach-dependent drag measured against the AIR-relative velocity.
 *  - 1-D motion along the launch rail, then free flight with thrust along the
 *    ground-velocity vector (a gravity-turn assumption).
 *  - Constant horizontal wind. Ballistic descent (no recovery system).
 *  - Impact point found by linear interpolation of the last step.
 */

const DEG = Math.PI / 180;
const DEFAULT_DT = 0.02;
const DEFAULT_MAX_TIME = 1800;
const DEFAULT_RECORD_INTERVAL = 0.05;

interface Context {
  params: RocketParameters;
  curve?: ThrustCurvePoint[];
  useWaveDrag: boolean;
  area: number;
  windX: number;
  windY: number;
  ux: number; // launch direction
  uy: number;
}

interface Forces {
  ax: number;
  ay: number;
  flow: number;   // propellant mass flow (kg/s)
  thrust: number; // N
  drag: number;   // N
  mach: number;
  rho: number;
  mass: number;
  q: number;      // dynamic pressure (Pa)
}

function thrustAt(ctx: Context, t: number, propellant: number): number {
  if (propellant <= 0) return 0;
  return getInstantaneousThrust(t, ctx.params.burnTime, ctx.params.thrust, ctx.curve);
}

/** Free-flight forces for state (y, vx, vy, propellant) at time t. */
function freeForces(ctx: Context, t: number, y: number, vx: number, vy: number, propellant: number): Forces {
  const { params } = ctx;
  const rho = getDensity(y);
  const a = getSpeedOfSound(y);
  const relVx = vx - ctx.windX;
  const relVy = vy - ctx.windY;
  const relSpeed = Math.hypot(relVx, relVy);
  const mach = relSpeed / a;
  const cd = getDragCoefficient(params.dragCoefficient, mach, ctx.useWaveDrag);
  const drag = getDragForce(rho, relSpeed, cd, ctx.area);
  const thrust = thrustAt(ctx, t, propellant);
  const mass = params.dryMass + Math.max(0, propellant);

  const speed = Math.hypot(vx, vy);
  const tx = speed > 0.1 ? vx / speed : ctx.ux;
  const ty = speed > 0.1 ? vy / speed : ctx.uy;

  const dx = relSpeed > 1e-9 ? relVx / relSpeed : 0;
  const dy = relSpeed > 1e-9 ? relVy / relSpeed : 0;

  return {
    ax: (thrust * tx - drag * dx) / mass,
    ay: (thrust * ty - drag * dy) / mass - getGravity(y),
    flow: getMassFlowRate(thrust, params.exhaustVelocity),
    thrust,
    drag,
    mach,
    rho,
    mass,
    q: 0.5 * rho * relSpeed * relSpeed,
  };
}

/** On-rail forces; motion is 1-D along the rail axis. Returns axial acceleration in ax/ay. */
function railForces(ctx: Context, t: number, s: number, vs: number, propellant: number): Forces {
  const { params } = ctx;
  const y = s * ctx.uy;
  const rho = getDensity(y);
  const a = getSpeedOfSound(y);
  const windAlong = ctx.windX * ctx.ux + ctx.windY * ctx.uy;
  const rel = vs - windAlong;
  const mach = Math.abs(rel) / a;
  const cd = getDragCoefficient(params.dragCoefficient, mach, ctx.useWaveDrag);
  const drag = getDragForce(rho, rel, cd, ctx.area) * Math.sign(rel);
  const thrust = thrustAt(ctx, t, propellant);
  const mass = params.dryMass + Math.max(0, propellant);

  let acc = (thrust - drag) / mass - getGravity(y) * ctx.uy;
  // The pad holds the rocket until thrust exceeds weight + drag.
  if (vs <= 0 && acc < 0) acc = 0;

  return {
    ax: acc * ctx.ux,
    ay: acc * ctx.uy,
    flow: getMassFlowRate(thrust, params.exhaustVelocity),
    thrust,
    drag: Math.abs(drag),
    mach,
    rho,
    mass,
    q: 0.5 * rho * rel * rel,
  };
}

type State = number[];
type Deriv = (t: number, s: State) => State;

function rk4(deriv: Deriv, t: number, s: State, h: number): State {
  const n = s.length;
  const k1 = deriv(t, s);
  const s2 = new Array<number>(n);
  for (let i = 0; i < n; i++) s2[i] = s[i] + 0.5 * h * k1[i];
  const k2 = deriv(t + 0.5 * h, s2);
  const s3 = new Array<number>(n);
  for (let i = 0; i < n; i++) s3[i] = s[i] + 0.5 * h * k2[i];
  const k3 = deriv(t + 0.5 * h, s3);
  const s4 = new Array<number>(n);
  for (let i = 0; i < n; i++) s4[i] = s[i] + h * k3[i];
  const k4 = deriv(t + h, s4);
  const out = new Array<number>(n);
  for (let i = 0; i < n; i++) out[i] = s[i] + (h / 6) * (k1[i] + 2 * k2[i] + 2 * k3[i] + k4[i]);
  return out;
}

const r2 = (v: number) => Math.round(v * 100) / 100;
const r3 = (v: number) => Math.round(v * 1000) / 1000;

/**
 * Runs a complete flight simulation.
 *
 * @param params Rocket and environment parameters
 * @param thrustCurve Optional thrust curve replacing constant thrust
 * @param useWaveDrag Apply the transonic drag rise
 * @param customTimeStep Integration step in seconds (default 0.02)
 * @param options Further numerical options
 */
export function runSimulation(
  params: RocketParameters,
  thrustCurve?: ThrustCurvePoint[],
  useWaveDrag: boolean = true,
  customTimeStep: number = DEFAULT_DT,
  options: SimulationOptions = {}
): SimulationResult {
  const dt = Math.max(1e-4, options.timeStep ?? customTimeStep);
  const maxTime = options.maxTime ?? DEFAULT_MAX_TIME;
  const recordInterval = options.recordInterval ?? DEFAULT_RECORD_INTERVAL;

  const launchRad = Math.min(90, Math.max(0.1, params.launchAngle)) * DEG;
  const { windX, windY } = getWindVelocity(params.windSpeed, params.windDirection);
  const ctx: Context = {
    params,
    curve: thrustCurve && thrustCurve.length > 0 ? thrustCurve : undefined,
    useWaveDrag: options.useWaveDrag ?? useWaveDrag,
    area: getCrossSectionalArea(params.diameter),
    windX,
    windY,
    ux: Math.cos(launchRad),
    uy: Math.sin(launchRad),
  };

  const railLength = Number.isFinite(params.railLength) && params.railLength > 0 ? params.railLength : 5;

  // When does the motor stop? For constant thrust the propellant may run out first.
  let burnEnd = getBurnEndTime(params.burnTime, ctx.curve);
  if (!ctx.curve && params.thrust > 0 && params.exhaustVelocity > 0) {
    burnEnd = Math.min(burnEnd, (params.propellantMass * params.exhaustVelocity) / params.thrust);
  }

  const peakThrust = ctx.curve ? Math.max(...ctx.curve.map((p) => p.thrust)) : params.thrust;
  const liftoffMass = params.dryMass + params.propellantMass;
  const thrustToWeight = (peakThrust / (liftoffMass * getGravity(0)));

  const telemetry: TelemetryPoint[] = [];

  // State
  let t = 0;
  let propellant = Math.max(0, params.propellantMass);
  let onRail = true;
  let s = 0;  // distance along rail
  let vs = 0; // speed along rail
  let x = 0;
  let y = 0;
  let vx = 0;
  let vy = 0;

  // Diagnostics
  let maxAltitude = 0;
  let apogeeTime = 0;
  let maxVelocity = 0;
  let maxAcceleration = 0;
  let maxMach = 0;
  let maxQ = 0;
  let maxQTime = 0;
  let burnoutAltitude = 0;
  let burnoutVelocity = 0;
  let burnoutRecorded = false;
  let railExitVelocity: number | undefined;
  let impactVelocity: number | undefined;
  let hasImpacted = false;
  let liftoff = true;
  let lastRecorded = -Infinity;

  const record = (f: Forces, force = false) => {
    const speed = Math.hypot(vx, vy);
    const acc = Math.hypot(f.ax, f.ay);
    if (speed > maxVelocity) maxVelocity = speed;
    if (acc > maxAcceleration) maxAcceleration = acc;
    if (f.mach > maxMach) maxMach = f.mach;
    if (f.q > maxQ) {
      maxQ = f.q;
      maxQTime = t;
    }
    if (y > maxAltitude) {
      maxAltitude = y;
      apogeeTime = t;
    }
    if (!burnoutRecorded && t >= burnEnd - 1e-9) {
      burnoutAltitude = y;
      burnoutVelocity = speed;
      burnoutRecorded = true;
    }
    if (force || t - lastRecorded >= recordInterval - 1e-9) {
      lastRecorded = t;
      telemetry.push({
        time: r3(t),
        altitude: r2(y),
        velocity: r2(speed),
        velocityX: r2(vx),
        velocityY: r2(vy),
        acceleration: r2(acc),
        accelerationX: r2(f.ax),
        accelerationY: r2(f.ay),
        mass: r2(f.mass),
        mach: r3(f.mach),
        downrange: r2(x),
        thrust: Math.round(f.thrust * 10) / 10,
        density: Math.round(f.rho * 1e5) / 1e5,
        dragForce: r2(f.drag),
      });
    }
  };

  while (t < maxTime) {
    // Diagnostics at the start of the step
    const f = onRail
      ? railForces(ctx, t, s, vs, propellant)
      : freeForces(ctx, t, y, vx, vy, propellant);
    record(f);

    // Never-leaves-the-pad detection: motor finished while still stationary on the rail.
    if (onRail && t > burnEnd + dt && vs <= 1e-9) {
      liftoff = false;
      break;
    }

    // Step size, split so a step ends exactly at burnout.
    let h = dt;
    let tNext = t + h;
    if (t < burnEnd - 1e-9 && t + h > burnEnd) {
      h = burnEnd - t;
      tNext = burnEnd; // land exactly on burnout to avoid drift
    }

    if (onRail) {
      const next = rk4(
        (tt, st) => {
          const ff = railForces(ctx, tt, st[0], st[1], st[2]);
          return [st[1], ff.ax * ctx.ux + ff.ay * ctx.uy, -ff.flow];
        },
        t,
        [s, vs, propellant],
        h
      );
      s = next[0];
      vs = Math.max(0, next[1]);
      propellant = Math.max(0, next[2]);
      t = tNext;

      if (s >= railLength) {
        railExitVelocity = vs;
        onRail = false;
        x = s * ctx.ux;
        y = s * ctx.uy;
        vx = vs * ctx.ux;
        vy = vs * ctx.uy;
      } else {
        x = s * ctx.ux;
        y = s * ctx.uy;
        vx = vs * ctx.ux;
        vy = vs * ctx.uy;
      }
    } else {
      const prev = { t, x, y, vx, vy };
      const next = rk4(
        (tt, st) => {
          const ff = freeForces(ctx, tt, st[1], st[2], st[3], st[4]);
          return [st[2], st[3], ff.ax, ff.ay, -ff.flow];
        },
        t,
        [x, y, vx, vy, propellant],
        h
      );
      x = next[0];
      y = next[1];
      vx = next[2];
      vy = next[3];
      propellant = Math.max(0, next[4]);
      t = tNext;

      if (y < 0) {
        // Linear interpolation of the impact instant inside the last step.
        const frac = prev.y > 0 ? prev.y / (prev.y - y) : 0;
        const tHit = prev.t + frac * h;
        x = prev.x + frac * (x - prev.x);
        vx = prev.vx + frac * (vx - prev.vx);
        vy = prev.vy + frac * (vy - prev.vy);
        y = 0;
        t = tHit;
        hasImpacted = true;
        impactVelocity = Math.hypot(vx, vy);
        const fi = freeForces(ctx, t, 0, vx, vy, propellant);
        fi.ax = 0;
        fi.ay = 0;
        record(fi, true);
        break;
      }
    }
  }

  // Make sure the final state is always the last sample (no-impact / no-liftoff cases).
  if (!hasImpacted && telemetry.length > 0 && telemetry[telemetry.length - 1].time < r3(t)) {
    const f = onRail
      ? railForces(ctx, t, s, vs, propellant)
      : freeForces(ctx, t, y, vx, vy, propellant);
    record(f, true);
  }

  const last = telemetry[telemetry.length - 1];
  const summary: FlightSummary = {
    maxAltitude: r2(maxAltitude),
    apogeeTime: r2(apogeeTime),
    maxVelocity: r2(maxVelocity),
    maxAcceleration: r2(maxAcceleration),
    maxMach: r2(maxMach),
    flightDuration: r2(last ? last.time : 0),
    range: r2(last ? last.downrange : 0),
    burnoutAltitude: r2(burnoutAltitude),
    burnoutVelocity: r2(burnoutVelocity),
    hasImpacted,
    liftoff,
    railExitVelocity: railExitVelocity === undefined ? undefined : r2(railExitVelocity),
    impactVelocity: impactVelocity === undefined ? undefined : r2(impactVelocity),
    maxDynamicPressure: Math.round(maxQ),
    maxDynamicPressureTime: r2(maxQTime),
    thrustToWeight: r2(thrustToWeight),
  };

  return { telemetry, summary, params };
}

/** Total impulse (N s) for display: curve integral, or thrust x burn time. */
export function getMotorImpulse(params: RocketParameters, curve?: ThrustCurvePoint[]): number {
  if (curve && curve.length > 1) return getTotalImpulse(curve);
  return params.thrust * params.burnTime;
}
