/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

/** Cross-sectional (reference) area in m^2 from a body diameter in m. */
export function getCrossSectionalArea(diameter: number): number {
  const radius = diameter / 2;
  return Math.PI * radius * radius;
}

// Drag-rise model parameters (multipliers on the subsonic Cd).
const DRAG_RISE_START = 0.8;     // Mach where drag begins to rise
const DRAG_PEAK_MACH = 1.05;     // Mach of the transonic drag peak
const DRAG_PEAK_FACTOR = 2.2;    // Cd multiplier at the peak
const SUPERSONIC_FLOOR = 1.1;    // Asymptotic multiplier at high Mach
const SUPERSONIC_DECAY = 0.3;    // Mach decay length of the post-peak recovery

function smoothstep(x: number): number {
  const c = Math.min(1, Math.max(0, x));
  return c * c * (3 - 2 * c);
}

/**
 * Cd multiplier as a function of Mach. Continuous everywhere:
 * 1 below Mach 0.8, a smooth rise to a transonic peak at Mach 1.05,
 * then an exponential recovery towards a supersonic floor.
 */
export function getWaveDragFactor(mach: number): number {
  if (!(mach > DRAG_RISE_START)) return 1;
  if (mach < DRAG_PEAK_MACH) {
    const x = (mach - DRAG_RISE_START) / (DRAG_PEAK_MACH - DRAG_RISE_START);
    return 1 + (DRAG_PEAK_FACTOR - 1) * smoothstep(x);
  }
  return (
    SUPERSONIC_FLOOR +
    (DRAG_PEAK_FACTOR - SUPERSONIC_FLOOR) * Math.exp(-(mach - DRAG_PEAK_MACH) / SUPERSONIC_DECAY)
  );
}

/**
 * Drag coefficient at a given Mach number.
 *
 * @param baseCd Subsonic drag coefficient
 * @param mach Mach number (airspeed / speed of sound)
 * @param useWaveDrag Apply the transonic/supersonic correction
 */
export function getDragCoefficient(baseCd: number, mach: number, useWaveDrag: boolean = true): number {
  return useWaveDrag ? baseCd * getWaveDragFactor(mach) : baseCd;
}

/** Drag force magnitude (N): 0.5 * rho * v^2 * Cd * A. */
export function getDragForce(
  density: number,
  relativeVelocity: number,
  dragCoefficient: number,
  area: number
): number {
  return 0.5 * density * relativeVelocity * relativeVelocity * dragCoefficient * area;
}
