/** One entry point for the designer: validation, mass, stability, drag and the simulator inputs. */
import { getTotalImpulse } from "../simulation/propulsion";
import type { RocketParameters, ThrustCurvePoint } from "../simulation/types";
import { centreOfPressure, dragEstimate } from "./aero";
import { aftRadius, componentLength, foreRadius, layout, referenceDiameter, totalLength } from "./geometry";
import { massProperties } from "./mass";
import type { Component, InnerTube, Motor, Part, Section, VehicleDesign } from "./types";

export interface Issue { severity: "error" | "warning"; id?: string; message: string }

const round = (v: number, digits: number) => Number(v.toFixed(digits));
const mm = (v: number) => `${+(v * 1000).toFixed(1)} mm`;

export function validate(design: VehicleDesign): Issue[] {
  const issues: Issue[] = [];
  const err = (c: Component | undefined, message: string) => issues.push({ severity: "error", id: c?.id, message: c ? `${c.name}: ${message}` : message });
  const warn = (c: Component | undefined, message: string) => issues.push({ severity: "warning", id: c?.id, message: c ? `${c.name}: ${message}` : message });
  const { sections } = design;
  if (sections.length === 0) {
    err(undefined, "Add a nose cone and a body tube.");
    return issues;
  }
  if (sections[0].kind !== "nosecone") err(sections[0], "the front section must be a nose cone.");

  const placed = layout(design);
  for (const p of placed) {
    const c = p.component as unknown as Record<string, unknown> & Component;
    for (const key of ["length", "diameter", "foreDiameter", "aftDiameter", "thickness", "rootChord", "span", "canopyDiameter", "burnTime"]) {
      const v = c[key];
      if (v !== undefined && !(typeof v === "number" && v > 0)) err(c, `${key} must be greater than zero.`);
    }
    for (const key of ["tipChord", "sweep", "position", "mass", "casingMass", "propellantMass", "averageThrust", "massOverride"]) {
      const v = c[key];
      if (v !== undefined && !(typeof v === "number" && v >= 0)) err(c, `${key} cannot be negative.`);
    }
  }
  if (issues.some((i) => i.severity === "error")) return issues;

  sections.forEach((s, i) => {
    if (s.kind === "nosecone") {
      if (i > 0) err(s, "a nose cone can only be at the front.");
      if (s.shape === "ogive" && s.length < s.diameter / 2) err(s, "a tangent ogive needs a length of at least its radius.");
    }
    const radius = s.kind === "transition" ? Math.min(s.foreDiameter, s.aftDiameter) / 2 : s.diameter / 2;
    if (s.thickness > radius) err(s, "wall thickness exceeds the radius.");
    const next = sections[i + 1];
    if (next && Math.abs(aftRadius(s) - foreRadius(next)) > 1e-5) {
      warn(next, `diameter steps from ${mm(2 * aftRadius(s))} to ${mm(2 * foreRadius(next))}. Add a transition or match them.`);
    }
  });

  for (const p of placed) {
    if (!p.parent) continue;
    const c = p.component as Part;
    const parent = p.parent as Section | InnerTube;
    const end = c.position + componentLength(c);
    if (end > parent.length + 1e-6) {
      (c.kind === "finset" ? warn : err)(c, `extends ${mm(end - parent.length)} past the back of ${parent.name}.`);
    }
    if (c.kind === "finset") {
      if (c.count !== 3 && c.count !== 4) err(c, "the stability method is valid for 3 or 4 fins.");
      if (p.section.kind !== "bodytube") err(c, "fins are supported on body tubes only.");
      continue;
    }
    if (c.kind === "launchlug") continue;
    if ("thickness" in c && c.thickness > c.diameter / 2) err(c, "wall thickness exceeds the radius.");
    const hostDiameter = parent.kind === "transition" ? Math.min(parent.foreDiameter, parent.aftDiameter) : parent.diameter;
    const bore = hostDiameter - 2 * parent.thickness;
    // Nose cones taper, so their contents are checked only against the base diameter.
    if (c.diameter > bore + 1e-6) err(c, `${mm(c.diameter)} does not fit inside ${parent.name} (${mm(bore)} inside diameter).`);
  }

  // Overlap between solid contents of the same parent. Couplers sit across joints and may overlap.
  const solid = placed.filter((p) => p.parent && ["innertube", "bulkhead", "parachute", "mass", "motor"].includes(p.component.kind));
  for (let i = 0; i < solid.length; i++) {
    for (let j = i + 1; j < solid.length; j++) {
      const a = solid[i], b = solid[j];
      if (a.parent !== b.parent) continue;
      const overlap = Math.min(a.x + a.length, b.x + b.length) - Math.max(a.x, b.x);
      if (overlap > 1e-6) warn(b.component, `overlaps ${a.component.name} by ${mm(overlap)}.`);
    }
  }

  const motors = placed.filter((p) => p.component.kind === "motor");
  if (motors.length > 1) err(motors[1].component, "clusters and staging are not supported yet. Keep one motor.");
  if (motors.length === 0) warn(undefined, "No motor fitted: the design cannot be flown.");
  for (const m of motors) {
    if (m.parent?.kind !== "innertube") warn(m.component, "is not inside a motor mount tube.");
  }
  if (!placed.some((p) => p.component.kind === "finset")) warn(undefined, "No fins: the rocket will very likely be unstable.");
  return issues;
}

export interface Flight {
  patch: Pick<RocketParameters, "dryMass" | "propellantMass" | "thrust" | "exhaustVelocity" | "burnTime" | "dragCoefficient" | "diameter">;
  thrustCurve?: ThrustCurvePoint[];
  curveName: string;
}

export function motorOf(design: VehicleDesign): Motor | undefined {
  return layout(design).map((p) => p.component).find((c): c is Motor => c.kind === "motor");
}

export function analyseDesign(design: VehicleDesign) {
  const issues = validate(design);
  const valid = !issues.some((i) => i.severity === "error");
  const mass = massProperties(design);
  const stability = centreOfPressure(design);
  const drag = dragEstimate(design);
  const diameter = referenceDiameter(design);
  const margin = (cg: number) => (diameter > 0 && stability.cnAlpha > 0 ? (stability.cp - cg) / diameter : NaN);
  const margins = { liftoff: margin(mass.liftoff.cg), burnout: margin(mass.burnout.cg) };

  if (valid) {
    const low = Math.min(margins.liftoff, margins.burnout);
    const high = Math.max(margins.liftoff, margins.burnout);
    if (!(low >= 0)) issues.push({ severity: "warning", message: "UNSTABLE: centre of pressure is ahead of centre of gravity. Do not fly this design." });
    else if (low < 1) issues.push({ severity: "warning", message: `Low stability margin (${low.toFixed(2)} cal). 1 to 2 calibres is the usual target.` });
    else if (high > 3) issues.push({ severity: "warning", message: `Over-stable (${high.toFixed(2)} cal): expect strong weathercocking in wind.` });
  }

  let flight: Flight | null = null;
  const motor = motorOf(design);
  if (valid && motor) {
    const curve = motor.thrustCurve && motor.thrustCurve.length > 1 ? motor.thrustCurve : undefined;
    const impulse = curve ? getTotalImpulse(curve) : motor.averageThrust * motor.burnTime;
    const burnTime = curve ? curve[curve.length - 1].time : motor.burnTime;
    const ve = motor.propellantMass > 0 ? impulse / motor.propellantMass : 0;
    if (ve < 100 || ve > 6000) {
      issues.push({ severity: "error", id: motor.id, message: `${motor.name}: impulse and propellant mass give an exhaust velocity of ${Math.round(ve)} m/s, outside 100 to 6000 m/s.` });
    } else {
      flight = {
        patch: {
          dryMass: round(mass.burnout.mass, 4),
          propellantMass: motor.propellantMass,
          thrust: curve ? Math.max(...curve.map((q) => q.thrust)) : motor.averageThrust,
          exhaustVelocity: round(ve, 1),
          burnTime,
          dragCoefficient: design.cdOverride ?? round(drag.total, 3),
          diameter,
        },
        thrustCurve: curve,
        curveName: curve ? motor.name : "",
      };
    }
  }
  return { issues, valid, mass, stability, drag, diameter, length: totalLength(design), margins, flight };
}
export type DesignAnalysis = ReturnType<typeof analyseDesign>;
