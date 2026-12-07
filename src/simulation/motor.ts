/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { RocketParameters, ThrustCurvePoint } from "./types";
import { getBurnEndTime, getTotalImpulse } from "./propulsion";
import { STANDARD_GRAVITY } from "./atmosphere";

/**
 * Thrust, exhaust velocity, burn time and propellant mass are linked by
 * `propellant = thrust x burnTime / Ve`. Entering all four independently usually
 * breaks that relation, which silently leaves dead propellant on board (or cuts the
 * engine early). This module measures the mismatch and proposes fixes.
 */

export type MotorStatus = "consistent" | "unburned" | "truncated";

export interface MotorFix {
  label: string;
  patch: Partial<RocketParameters>;
}

export interface MotorAnalysis {
  status: MotorStatus;
  /** Propellant flow at nominal thrust (kg/s). */
  massFlow: number;
  /** Time to burn all propellant at the nominal flow (s). */
  depletionTime: number;
  /** Time the engine actually fires (s). */
  effectiveBurnTime: number;
  propellantBurned: number;
  propellantUnburned: number;
  totalImpulse: number;
  /** Specific impulse (s) = Ve / g0. */
  specificImpulse: number;
  /** Ideal rocket-equation delta-v for the burned propellant (m/s). */
  idealDeltaV: number;
  thrustToWeight: number;
  fixes: MotorFix[];
}

const round = (v: number, digits = 3) => {
  const f = 10 ** digits;
  return Math.round(v * f) / f;
};

/** Tolerance before a mismatch is reported (fraction of propellant mass). */
const TOLERANCE = 0.03;

export function analyzeMotor(params: RocketParameters, curve?: ThrustCurvePoint[]): MotorAnalysis {
  const { thrust, exhaustVelocity: ve, propellantMass, dryMass, burnTime } = params;
  const hasCurve = !!curve && curve.length > 1;

  const impulse = hasCurve ? getTotalImpulse(curve!) : thrust * burnTime;
  const peakThrust = hasCurve ? Math.max(...curve!.map((p) => p.thrust)) : thrust;
  const configuredBurn = getBurnEndTime(burnTime, hasCurve ? curve : undefined);

  const massFlow = ve > 0 && thrust > 0 ? thrust / ve : 0;
  const wanted = ve > 0 ? impulse / ve : 0; // propellant the thrust profile wants to consume
  const burned = Math.min(propellantMass, wanted);
  const unburned = Math.max(0, propellantMass - burned);

  const depletionTime = hasCurve
    ? configuredBurn
    : massFlow > 0
      ? propellantMass / massFlow
      : Infinity;
  const effectiveBurnTime = Math.min(configuredBurn, depletionTime);

  const m0 = dryMass + propellantMass;
  const mf = m0 - burned;
  const idealDeltaV = mf > 0 && m0 > mf ? ve * Math.log(m0 / mf) : 0;

  let status: MotorStatus = "consistent";
  if (propellantMass > 0 && unburned > TOLERANCE * propellantMass) status = "unburned";
  else if (wanted > propellantMass * (1 + TOLERANCE)) status = "truncated";

  const fixes: MotorFix[] = [];
  if (!hasCurve && ve > 0 && thrust > 0 && status !== "consistent") {
    const matchedPropellant = round(wanted, 3);
    const matchedBurn = round(depletionTime, 2);
    const matchedThrust = burnTime > 0 ? round((propellantMass * ve) / burnTime, 1) : 0;

    if (matchedPropellant > 0) {
      fixes.push({
        label: `Set propellant to ${matchedPropellant} kg`,
        patch: { propellantMass: matchedPropellant },
      });
    }
    if (Number.isFinite(matchedBurn) && matchedBurn > 0) {
      fixes.push({
        label: `Set burn time to ${matchedBurn} s`,
        patch: { burnTime: matchedBurn },
      });
    }
    if (matchedThrust > 0) {
      fixes.push({
        label: `Set thrust to ${matchedThrust} N`,
        patch: { thrust: matchedThrust },
      });
    }
  } else if (hasCurve && status === "unburned" && ve > 0) {
    fixes.push({
      label: `Set propellant to ${round(wanted, 3)} kg`,
      patch: { propellantMass: round(wanted, 3) },
    });
  }

  return {
    status,
    massFlow: round(massFlow, 4),
    depletionTime: Number.isFinite(depletionTime) ? round(depletionTime, 2) : 0,
    effectiveBurnTime: Number.isFinite(effectiveBurnTime) ? round(effectiveBurnTime, 2) : 0,
    propellantBurned: round(burned, 3),
    propellantUnburned: round(unburned, 3),
    totalImpulse: round(impulse, 1),
    specificImpulse: round(ve / STANDARD_GRAVITY, 1),
    idealDeltaV: round(idealDeltaV, 1),
    thrustToWeight: m0 > 0 ? round(peakThrust / (m0 * STANDARD_GRAVITY), 2) : 0,
    fixes,
  };
}

/** NAR/Tripoli-style motor class letter from total impulse (N s). */
export function motorClass(totalImpulse: number): string {
  if (totalImpulse <= 0) return "-";
  if (totalImpulse <= 0.3125) return "1/8A";
  if (totalImpulse <= 0.625) return "1/4A";
  if (totalImpulse <= 1.25) return "1/2A";
  const letters = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
  let top = 2.5;
  for (let i = 0; i < letters.length; i++) {
    if (totalImpulse <= top) return letters[i];
    top *= 2;
  }
  return "Z+";
}
