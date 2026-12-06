/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * Computes rocket cross-sectional area from its diameter.
 *
 * @param diameter Diameter in meters
 * @returns Cross-sectional area in m^2
 */
export function getCrossSectionalArea(diameter: number): number {
  const radius = diameter / 2;
  return Math.PI * radius * radius;
}

/**
 * Calculates dynamic wave-drag coefficient based on Mach number.
 * Transonic fluid mechanics dictate a severe drag surge (wave drag)
 * close to Mach 1 due to compression shock fronts.
 *
 * @param baseCd The initial static drag coefficient at subsonic speeds
 * @param mach current Mach number
 * @param useWaveDrag whether to apply Mach-dependent compressibility corrections
 * @returns Corrected drag coefficient
 */
export function getDragCoefficient(baseCd: number, mach: number, useWaveDrag: boolean = true): number {
  if (!useWaveDrag) {
    return baseCd;
  }

  // Purely subsonic
  if (mach < 0.85) {
    return baseCd;
  }

  // Transonic expansion (Mach 0.85 to 1.2) - standard Prandtl-Glauert compression peak
  if (mach >= 0.85 && mach < 1.2) {
    const t = (mach - 0.85) / 0.35; // 0 to 1
    // Peak thrust coefficient increases by about 2.2x at Mach 1.05
    const peakMultiplier = 2.2;
    const factor = 1.0 + (peakMultiplier - 1.0) * Math.sin(t * Math.PI);
    return baseCd * factor;
  }

  // Supersonic recovery (Mach >= 1.2)
  // Drag reduces proportionally to Mach as wave angles sharpen: Cd ≈ Cd0 *( 1 + 1.2 / M^2 )
  return baseCd * (1.1 + 0.6 / (mach * mach));
}

/**
 * Calculates aerodynamic drag force.
 * F_d = 0.5 * rho * v^2 * Cd * A
 *
 * @param density Atmospheric density (kg/m^3)
 * @param relativeVelocity Relative velocity vector magnitude to wind (m/s)
 * @param dragCoefficient Drag coefficient (dimensionless)
 * @param area Cross-sectional area (m^2)
 * @returns Drag force magnitude in Newtons (N)
 */
export function getDragForce(
  density: number,
  relativeVelocity: number,
  dragCoefficient: number,
  area: number
): number {
  return 0.5 * density * relativeVelocity * relativeVelocity * dragCoefficient * area;
}
