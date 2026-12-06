/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * Calculates atmospheric density at a given altitude.
 * Formual specified: rho = 1.225 * exp(-altitude / 8500)
 *
 * @param altitude Altitude in meters (y >= 0)
 * @returns Density in kg/m^3
 */
export function getDensity(altitude: number): number {
  const alt = Math.max(0, altitude);
  return 1.225 * Math.exp(-alt / 8500);
}

/**
 * Calculates the speed of sound at a given altitude based on standard thermal lapse rates.
 * Under standard conditions:
 * - Troposphere (0 to 11,000 m): Temp drops by 6.5°C per km starting at 15°C (288.15 K)
 * - Lower Stratosphere (11,000+ m): Temp stays relatively constant at -56.5°C (216.65 K)
 *
 * @param altitude Altitude in meters
 * @returns Speed of sound in m/s
 */
export function getSpeedOfSound(altitude: number): number {
  const alt = Math.max(0, altitude);
  let temperatureK = 288.15; // Sea level temperature in Kelvins

  if (alt < 11000) {
    temperatureK -= 0.0065 * alt;
  } else {
    temperatureK = 216.65; // Stable stratosphere temperature
  }

  // Speed of sound in dry air: c = sqrt(gamma * R * T)
  // gamma = 1.4 (ratio of specific heats), R = 287.058 J/(kg*K) (specific gas constant for air)
  // sqrt(1.4 * 287.058) ≈ 20.0468
  return 20.0468 * Math.sqrt(temperatureK);
}
