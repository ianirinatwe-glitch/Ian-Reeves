/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * Calculates horizontal and vertical wind velocity vectors.
 * For standard rocket simulations, wind is modeled as primarily horizontal.
 *
 * @param windSpeed Speed of wind in m/s
 * @param windDirection Direction wind is blowing TOWARDS in degrees (0 = blowing right/+X, 180 = left/-X)
 * @returns Object with windX and windY components
 */
export function getWindVelocity(windSpeed: number, windDirection: number): { windX: number; windY: number } {
  // Convert direction to radians
  const angleRad = (windDirection * Math.PI) / 180;
  return {
    windX: windSpeed * Math.cos(angleRad),
    windY: 0, // Vertical wind currents are generally small or neglected in standard ballistic sims
  };
}

/**
 * Computes rocket relative velocity vector with respect to the surrounding air mass.
 * v_relative = v_rocket - v_wind
 *
 * @param vx Rocket velocity x-component (m/s)
 * @param vy Rocket velocity y-component (m/s)
 * @param windX Wind velocity x-component (m/s)
 * @param windY Wind velocity y-component (m/s)
 */
export function getRelativeVelocity(
  vx: number,
  vy: number,
  windX: number,
  windY: number
): { relVx: number; relVy: number; relSpeed: number } {
  const relVx = vx - windX;
  const relVy = vy - windY;
  const relSpeed = Math.sqrt(relVx * relVx + relVy * relVy);

  return { relVx, relVy, relSpeed };
}
