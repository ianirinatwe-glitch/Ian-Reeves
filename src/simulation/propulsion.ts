/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { ThrustCurvePoint } from "./types";

/**
 * Parses a thrust curve from CSV text. Accepts comma or semicolon separators,
 * `#` comment lines, an optional header row, and CRLF line endings.
 * Negative thrust values are clamped to zero. Result is sorted by time.
 */
export function parseThrustCurve(csvText: string): ThrustCurvePoint[] {
  const points: ThrustCurvePoint[] = [];

  for (const rawLine of csvText.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;

    const parts = line.split(/[;,\t]/);
    if (parts.length < 2) continue;

    const time = parseFloat(parts[0]);
    const thrust = parseFloat(parts[1]);
    if (Number.isFinite(time) && Number.isFinite(thrust) && time >= 0) {
      points.push({ time, thrust: Math.max(0, thrust) });
    }
  }

  return points.sort((a, b) => a.time - b.time);
}

/** Time (s) at which the engine stops producing thrust. */
export function getBurnEndTime(burnTime: number, curve?: ThrustCurvePoint[]): number {
  if (curve && curve.length > 0) return curve[curve.length - 1].time;
  return Math.max(0, burnTime);
}

/** Total impulse (N s) of a curve using the trapezoid rule. */
export function getTotalImpulse(curve: ThrustCurvePoint[]): number {
  let impulse = 0;
  for (let i = 1; i < curve.length; i++) {
    impulse += 0.5 * (curve[i].thrust + curve[i - 1].thrust) * (curve[i].time - curve[i - 1].time);
  }
  return impulse;
}

/**
 * Instantaneous thrust (N) at time `time`. Uses linear interpolation over the
 * curve when present, otherwise constant thrust until `burnTime`.
 */
export function getInstantaneousThrust(
  time: number,
  burnTime: number,
  nominalThrust: number,
  curve?: ThrustCurvePoint[]
): number {
  if (time < 0) return 0;

  if (curve && curve.length > 0) {
    const first = curve[0];
    const last = curve[curve.length - 1];
    if (time < first.time || time > last.time) return 0;

    // Binary search for the interval containing `time`.
    let lo = 0;
    let hi = curve.length - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (curve[mid].time <= time) lo = mid;
      else hi = mid;
    }
    const p1 = curve[lo];
    const p2 = curve[hi];
    const dt = p2.time - p1.time;
    if (dt <= 0) return p1.thrust;
    return p1.thrust + ((time - p1.time) / dt) * (p2.thrust - p1.thrust);
  }

  return time <= burnTime ? Math.max(0, nominalThrust) : 0;
}

/** Propellant mass flow (kg/s): thrust / exhaust velocity. */
export function getMassFlowRate(thrust: number, exhaustVelocity: number): number {
  if (exhaustVelocity <= 0 || thrust <= 0) return 0;
  return thrust / exhaustVelocity;
}
