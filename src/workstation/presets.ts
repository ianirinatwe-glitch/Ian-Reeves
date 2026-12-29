/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type { RocketParameters } from "../simulation/types";

export interface Preset {
  name: string;
  short: string;
  params: RocketParameters;
}

/**
 * Baseline vehicles. Propellant mass is chosen so that
 * thrust x burnTime / exhaustVelocity matches it (no dead propellant).
 */
export const PRESETS = {
  sounding: {
    name: "Sounding Rocket (Class-M)",
    short: "Sounding",
    params: {
      dryMass: 12.5,
      propellantMass: 2.86,
      thrust: 1400.0,
      exhaustVelocity: 2200.0,
      burnTime: 4.5,
      dragCoefficient: 0.45,
      diameter: 0.15,
      launchAngle: 85,
      windSpeed: 4.0,
      windDirection: 180,
      railLength: 6.0,
    },
  },
  model: {
    name: "Hobby Model Rocket (E-motor)",
    short: "Model",
    params: {
      dryMass: 0.25,
      propellantMass: 0.076,
      thrust: 40.0,
      exhaustVelocity: 950.0,
      burnTime: 1.8,
      dragCoefficient: 0.52,
      diameter: 0.04,
      launchAngle: 90,
      windSpeed: 2.0,
      windDirection: 180,
      railLength: 1.5,
    },
  },
  heavy: {
    name: "Suborbital Cargo Carrier (Booster S1)",
    short: "Heavy",
    params: {
      dryMass: 450.0,
      propellantMass: 204.3,
      thrust: 48000.0,
      exhaustVelocity: 2820.0,
      burnTime: 12.0,
      dragCoefficient: 0.38,
      diameter: 0.65,
      launchAngle: 80,
      windSpeed: 8.5,
      windDirection: 120,
      railLength: 20.0,
    },
  },
} as const satisfies Record<string, Preset>;

export type PresetKey = keyof typeof PRESETS;

export const DEFAULT_PRESET: PresetKey = "sounding";

export const isPresetKey = (key: string): key is PresetKey => key in PRESETS;

export const DEFAULT_MC_CONFIG = {
  runs: 100,
  thrustVariation: 4.5,
  windVariation: 1.5,
  launchAngleVariation: 1.2,
  massVariation: 0.6,
};

/** Default 1-sigma dry-mass scatter (kg): 5% of dry mass, capped so large vehicles keep the earlier 0.6 kg. */
export const defaultMassVariation = (dryMass: number) =>
  Math.min(DEFAULT_MC_CONFIG.massVariation, Number((0.05 * dryMass).toFixed(3)));
