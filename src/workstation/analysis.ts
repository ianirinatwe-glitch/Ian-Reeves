/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type { FlightSummary, RocketParameters, ThrustCurvePoint } from "../simulation/types";
import { analyzeMotor } from "../simulation/motor";

export type Severity = "critical" | "warning" | "info";

export interface Finding {
  id: string;
  severity: Severity;
  title: string;
  detail: string;
}

const ORDER: Record<Severity, number> = { critical: 0, warning: 1, info: 2 };

/**
 * Turns raw simulation results into plain-language findings an engineer would want
 * to see before trusting a flight. Thresholds follow common amateur-rocketry practice
 * (rail exit speed >= 15 m/s, thrust-to-weight >= 5) and are advisory only.
 */
export function assessFlight(
  summary: FlightSummary,
  params: RocketParameters,
  options: { useWaveDrag: boolean; thrustCurve?: ThrustCurvePoint[] }
): Finding[] {
  const out: Finding[] = [];
  const motor = analyzeMotor(params, options.thrustCurve);

  if (summary.liftoff === false) {
    out.push({
      id: "no-liftoff",
      severity: "critical",
      title: "Vehicle never leaves the launch rail",
      detail: `Peak thrust-to-weight is ${motor.thrustToWeight}. It must be above 1 to lift off, and about 5 or more for a safe departure.`,
    });
    return out.sort((a, b) => ORDER[a.severity] - ORDER[b.severity]);
  }

  if (motor.status === "unburned") {
    out.push({
      id: "dead-propellant",
      severity: "warning",
      title: "Part of the propellant is never burned",
      detail: `Thrust x burn time consumes ${motor.propellantBurned} kg of ${params.propellantMass} kg. The other ${motor.propellantUnburned} kg flies as dead weight.`,
    });
  } else if (motor.status === "truncated") {
    out.push({
      id: "propellant-runs-out",
      severity: "warning",
      title: "Propellant runs out before the configured burn time",
      detail: `At this flow rate the tank empties after ${motor.depletionTime} s, so the engine cuts off before ${params.burnTime} s.`,
    });
  }

  const tw = summary.thrustToWeight ?? motor.thrustToWeight;
  if (tw < 5) {
    out.push({
      id: "low-twr",
      severity: tw < 2 ? "critical" : "warning",
      title: `Low thrust-to-weight ratio (${tw})`,
      detail: "Below about 5:1 the rocket leaves the rail slowly and is easily pushed off course by wind.",
    });
  }

  if (summary.railExitVelocity !== undefined && summary.railExitVelocity < 15) {
    out.push({
      id: "slow-rail-exit",
      severity: summary.railExitVelocity < 8 ? "critical" : "warning",
      title: `Slow rail exit (${summary.railExitVelocity} m/s)`,
      detail: "Fins need roughly 15 m/s of airflow to stabilize the rocket. Use a longer rail or more thrust.",
    });
  }

  if (!options.useWaveDrag && summary.maxMach > 0.8) {
    out.push({
      id: "no-wave-drag",
      severity: "warning",
      title: "Transonic drag is switched off",
      detail: `The rocket reaches Mach ${summary.maxMach}. Without the drag rise near Mach 1 the predicted apogee will be too high.`,
    });
  } else if (summary.maxMach > 0.8 && summary.maxMach < 1.3) {
    out.push({
      id: "transonic",
      severity: "info",
      title: `Transonic flight (Mach ${summary.maxMach})`,
      detail: "Drag peaks near Mach 1. Results are most sensitive to the drag model in this regime.",
    });
  }

  if ((summary.maxDynamicPressure ?? 0) > 30000) {
    out.push({
      id: "max-q",
      severity: "info",
      title: `High dynamic pressure (${(summary.maxDynamicPressure! / 1000).toFixed(1)} kPa)`,
      detail: `Peak aerodynamic load occurs at T+${summary.maxDynamicPressureTime} s. Check fin flutter and airframe strength.`,
    });
  }

  if (summary.hasImpacted && (summary.impactVelocity ?? 0) > 20) {
    out.push({
      id: "ballistic-descent",
      severity: "info",
      title: `Ballistic impact at ${summary.impactVelocity} m/s`,
      detail: "No recovery system is modeled. A parachute would reduce this to a few meters per second.",
    });
  }

  if (!summary.hasImpacted) {
    out.push({
      id: "no-impact",
      severity: "info",
      title: "Flight did not end in ground impact",
      detail: "The simulation reached its time limit while still airborne, so range and duration are partial.",
    });
  }

  return out.sort((a, b) => ORDER[a.severity] - ORDER[b.severity]);
}

export interface FlightEvent {
  id: string;
  label: string;
  time: number;
  altitude?: number;
  detail?: string;
}

/** Key flight events in time order, for the overview timeline. */
export function flightEvents(summary: FlightSummary, burnEnd: number): FlightEvent[] {
  const events: FlightEvent[] = [{ id: "ignition", label: "Ignition", time: 0, altitude: 0 }];

  if (summary.railExitVelocity !== undefined) {
    events.push({
      id: "rail",
      label: "Rail exit",
      time: 0,
      detail: `${Math.round(summary.railExitVelocity * 10) / 10} m/s`,
    });
  }
  if (summary.maxDynamicPressureTime !== undefined && (summary.maxDynamicPressure ?? 0) > 0) {
    events.push({
      id: "maxq",
      label: "Max-Q",
      time: summary.maxDynamicPressureTime,
      detail: `${((summary.maxDynamicPressure ?? 0) / 1000).toFixed(1)} kPa`,
    });
  }
  if (summary.liftoff !== false) {
    events.push({
      id: "burnout",
      label: "Burnout",
      time: Math.round(burnEnd * 100) / 100,
      altitude: summary.burnoutAltitude,
      detail: `${Math.round(summary.burnoutVelocity)} m/s`,
    });
    events.push({
      id: "apogee",
      label: "Apogee",
      time: summary.apogeeTime,
      altitude: summary.maxAltitude,
    });
  }
  if (summary.hasImpacted) {
    events.push({
      id: "impact",
      label: "Impact",
      time: summary.flightDuration,
      altitude: 0,
      detail: summary.impactVelocity !== undefined ? `${Math.round(summary.impactVelocity)} m/s` : undefined,
    });
  }

  // Rail exit happens early; place it just after ignition, before max-Q.
  return events.sort((a, b) => a.time - b.time || order(a.id) - order(b.id));
}

function order(id: string): number {
  return ["ignition", "rail", "maxq", "burnout", "apogee", "impact"].indexOf(id);
}
