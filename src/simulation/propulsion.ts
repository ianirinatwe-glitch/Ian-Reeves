/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { ThrustCurvePoint } from "./types";

/**
 * Parses thrust curve data from raw CSV.
 * Supported format:
 * time,thrust
 * 0.0,0
 * 0.1,50
 * ...
 *
 * @param csvText Raw CSV string
 * @returns Sorted array of ThrustCurvePoints
 */
export function parseThrustCurve(csvText: string): ThrustCurvePoint[] {
  const points: ThrustCurvePoint[] = [];
  const lines = csvText.split("\n");

  for (let line of lines) {
    line = line.trim();
    if (!line || line.startsWith("#") || line.toLowerCase().startsWith("time")) {
      continue;
    }

    const parts = line.split(/[;,]/);
    if (parts.length >= 2) {
      const time = parseFloat(parts[0]);
      const thrust = parseFloat(parts[1]);

      if (!isNaN(time) && !isNaN(thrust)) {
        points.push({ time, thrust });
      }
    }
  }

  // Sort by time to ensure linear search works correctly
  return points.sort((a, b) => a.time - b.time);
}

/**
 * Resolves instantaneous thrust at a specific simulation time.
 * Supports constant burner parameters or dynamic CSV thrust curves.
 *
 * @param time Current flight time (s)
 * @param burnTime Burn time for constant thrust fallback (s)
 * @param nominalThrust Static nominal thrust (N)
 * @param curve Optional custom thrust curve array
 * @returns Instantaneous thrust (N)
 */
export function getInstantaneousThrust(
  time: number,
  burnTime: number,
  nominalThrust: number,
  curve?: ThrustCurvePoint[]
): number {
  if (time < 0) {
    return 0;
  }

  // Case A: Custom curve interpolation
  if (curve && curve.length > 0) {
    const lastPoint = curve[curve.length - 1];
    if (time > lastPoint.time) {
      return 0;
    }

    // Binary search or linear scan for interpolation interval
    // Since curves typically have dozens or hundreds of lines, a fast linear scan is fine
    for (let i = 0; i < curve.length - 1; i++) {
      const p1 = curve[i];
      const p2 = curve[i + 1];

      if (time >= p1.time && time <= p2.time) {
        const deltaT = p2.time - p1.time;
        if (deltaT === 0) return p1.thrust;
        const ratio = (time - p1.time) / deltaT;
        return p1.thrust + ratio * (p2.thrust - p1.thrust);
      }
    }
    return 0;
  }

  // Case B: Constant thrust fallback
  if (time <= burnTime) {
    return nominalThrust;
  }

  return 0;
}

/**
 * Calculates propellant consumption mass flow rate (kg/s).
 * dm/dt = Thrust / ExhaustVelocity
 *
 * @param thrust Instantaneous thrust (N)
 * @param exhaustVelocity Exhaust velocity (m/s)
 * @returns Propellant flow rate (kg/s)
 */
export function getMassFlowRate(thrust: number, exhaustVelocity: number): number {
  if (exhaustVelocity <= 0 || thrust <= 0) {
    return 0;
  }
  return thrust / exhaustVelocity;
}
