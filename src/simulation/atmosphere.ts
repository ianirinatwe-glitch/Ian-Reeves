/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * International Standard Atmosphere (ISA, 1976) up to 84.852 km geopotential,
 * with an isothermal exponential extrapolation above that.
 */

const G0 = 9.80665;          // m/s^2, standard gravity
const R_AIR = 287.05287;     // J/(kg K), specific gas constant of dry air
const GAMMA = 1.4;           // ratio of specific heats
const R_GEOPOTENTIAL = 6356766; // m, radius used for geopotential height
const R_EARTH = 6371000;     // m, mean radius used for gravity
const P_SEA_LEVEL = 101325;  // Pa
const T_SEA_LEVEL = 288.15;  // K

interface Layer {
  base: number;     // geopotential height of layer base (m)
  temp: number;     // temperature at base (K)
  lapse: number;    // dT/dH (K/m)
  pressure: number; // pressure at base (Pa), filled in below
}

const LAYERS: Layer[] = [
  { base: 0, temp: T_SEA_LEVEL, lapse: -0.0065, pressure: P_SEA_LEVEL },
  { base: 11000, temp: 216.65, lapse: 0, pressure: 0 },
  { base: 20000, temp: 216.65, lapse: 0.001, pressure: 0 },
  { base: 32000, temp: 228.65, lapse: 0.0028, pressure: 0 },
  { base: 47000, temp: 270.65, lapse: 0, pressure: 0 },
  { base: 51000, temp: 270.65, lapse: -0.0028, pressure: 0 },
  { base: 71000, temp: 214.65, lapse: -0.002, pressure: 0 },
];
const TOP_OF_MODEL = 84852; // m geopotential

/** Pressure at height `dh` above the base of a layer. */
function layerPressure(layer: Layer, dh: number): number {
  if (layer.lapse === 0) {
    return layer.pressure * Math.exp((-G0 * dh) / (R_AIR * layer.temp));
  }
  const t = layer.temp + layer.lapse * dh;
  return layer.pressure * Math.pow(t / layer.temp, -G0 / (R_AIR * layer.lapse));
}

// Chain base pressures layer by layer.
for (let i = 1; i < LAYERS.length; i++) {
  const below = LAYERS[i - 1];
  LAYERS[i].pressure = layerPressure(below, LAYERS[i].base - below.base);
}

const T_TOP = LAYERS[6].temp + LAYERS[6].lapse * (TOP_OF_MODEL - LAYERS[6].base);
const P_TOP = layerPressure(LAYERS[6], TOP_OF_MODEL - LAYERS[6].base);

/** Converts geometric altitude (m) to geopotential height (m). */
function toGeopotential(altitude: number): number {
  return (R_GEOPOTENTIAL * altitude) / (R_GEOPOTENTIAL + altitude);
}

interface AtmosphereState {
  temperature: number; // K
  pressure: number;    // Pa
}

function state(altitude: number): AtmosphereState {
  const h = toGeopotential(Math.max(0, altitude));

  if (h >= TOP_OF_MODEL) {
    const p = P_TOP * Math.exp((-G0 * (h - TOP_OF_MODEL)) / (R_AIR * T_TOP));
    return { temperature: T_TOP, pressure: p };
  }

  let layer = LAYERS[0];
  for (let i = LAYERS.length - 1; i >= 0; i--) {
    if (h >= LAYERS[i].base) {
      layer = LAYERS[i];
      break;
    }
  }
  const dh = h - layer.base;
  return {
    temperature: layer.temp + layer.lapse * dh,
    pressure: layerPressure(layer, dh),
  };
}

/** Air temperature (K) at geometric altitude (m). */
export function getTemperature(altitude: number): number {
  return state(altitude).temperature;
}

/** Static air pressure (Pa) at geometric altitude (m). */
export function getPressure(altitude: number): number {
  return state(altitude).pressure;
}

/** Air density (kg/m^3) at geometric altitude (m). Sea level = 1.225. */
export function getDensity(altitude: number): number {
  const s = state(altitude);
  return s.pressure / (R_AIR * s.temperature);
}

/** Speed of sound (m/s) at geometric altitude (m). */
export function getSpeedOfSound(altitude: number): number {
  return Math.sqrt(GAMMA * R_AIR * state(altitude).temperature);
}

/** Gravitational acceleration (m/s^2) at geometric altitude (m). */
export function getGravity(altitude: number): number {
  const r = R_EARTH / (R_EARTH + Math.max(0, altitude));
  return G0 * r * r;
}

export const STANDARD_GRAVITY = G0;
