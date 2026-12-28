import { test } from "node:test";
import assert from "node:assert/strict";
import { centreOfPressure, dragEstimate, sectionVolume, skinFriction } from "./aero";
import { analyseDesign, validate } from "./analysis";
import { addComponent, createComponent, duplicateComponent, findComponent, parseDesign, removeComponent, starterDesign, updateComponent } from "./design";
import { parseEng } from "./engFile";
import { massProperties } from "./mass";
import { runSimulation } from "../simulation/trajectory";
import type { BodyTube, FinSet, NoseCone, VehicleDesign } from "./types";

const close = (a: number, b: number, rel = 1e-3, msg?: string) => assert.ok(Math.abs(a - b) <= Math.abs(b) * rel + 1e-12, msg ?? `${a} != ${b}`);
const nose = (shape: NoseCone["shape"], length = 0.3, diameter = 0.1) =>
  ({ ...createComponent("nosecone"), shape, length, diameter }) as NoseCone;
const tube = (length: number, extra: Partial<BodyTube> = {}) => ({ ...createComponent("bodytube"), length, diameter: 0.1, ...extra }) as BodyTube;
const rocket = (...sections: VehicleDesign["sections"]): VehicleDesign => ({ schema: 1, name: "t", sections });

test("nose volumes match the closed-form solids", () => {
  const base = Math.PI * 0.05 ** 2;
  close(sectionVolume(nose("conical")), (base * 0.3) / 3);
  close(sectionVolume(nose("elliptical")), (2 * base * 0.3) / 3);
  close(sectionVolume(nose("vonkarman")), (base * 0.3) / 2);
});

test("nose centre of pressure matches Barrowman values", () => {
  const at = (s: NoseCone["shape"]) => centreOfPressure(rocket(nose(s))).cp / 0.3;
  close(at("conical"), 2 / 3);
  close(at("elliptical"), 1 / 3);
  close(at("vonkarman"), 0.5);
  close(at("ogive"), 0.466, 0.01);
});

test("cylindrical shell mass, CG and inertia match analytic results", () => {
  const t = tube(1, { thickness: 0.002, material: "aluminium" });
  const m = massProperties(rocket(t)).liftoff;
  const ro = 0.05, ri = 0.048, mass = 2700 * Math.PI * (ro ** 2 - ri ** 2) * 1;
  close(m.mass, mass);
  close(m.cg, 0.5);
  close(m.iRoll, (mass / 2) * (ro ** 2 + ri ** 2));
  close(m.iPitch, (mass / 12) * (3 * (ro ** 2 + ri ** 2) + 1));
});

test("Barrowman fin set matches a hand calculation", () => {
  // d=0.1, r=0.05, s=0.1, Cr=0.2, Ct=0.1, sweep=0.1, N=4
  const fin = { ...createComponent("finset"), count: 4, rootChord: 0.2, tipChord: 0.1, span: 0.1, sweep: 0.1, position: 0.8 } as FinSet;
  const s = centreOfPressure(rocket(nose("conical"), tube(1, { children: [fin] })));
  const mid = Math.hypot(0.1, 0.1 + 0.05 - 0.1);
  const cnFin = (1 + 0.05 / 0.15) * ((4 * 4) / (1 + Math.sqrt(1 + ((2 * mid) / 0.3) ** 2)));
  const xFin = 0.3 + 0.8 + (0.1 * 0.4) / 0.9 + (0.3 - 0.02 / 0.3) / 6;
  close(s.parts[1].cnAlpha, cnFin);
  close(s.parts[1].x, xFin);
  close(s.cp, (2 * 0.2 + cnFin * xFin) / (2 + cnFin));
});

test("propellant burn removes exactly the propellant mass", () => {
  const d = starterDesign();
  const m = massProperties(d);
  close(m.liftoff.mass - m.burnout.mass, m.propellant, 1e-9);
  close(m.payload, 0.12, 1e-9);
  assert.ok(m.burnout.cg < m.liftoff.cg, "aft motor burning out moves CG forward");
});

test("drag build-up is in a plausible range and sums its parts", () => {
  const c = dragEstimate(starterDesign());
  close(c.total, c.friction + c.base + c.pressure + c.fins + c.lugs, 1e-9);
  assert.ok(c.total > 0.3 && c.total < 0.8, `Cd ${c.total}`);
  close(skinFriction(1e6, 10), 1 / (1.5 * Math.log(1e6) - 5.6) ** 2, 1e-9);
});

test("starter design is valid, stable and flies in the existing simulator", () => {
  const a = analyseDesign(starterDesign());
  assert.deepEqual(a.issues.filter((i) => i.severity === "error"), []);
  assert.ok(a.margins.liftoff > 1 && a.margins.liftoff < 3.5, `margin ${a.margins.liftoff}`);
  const sim = runSimulation({ ...a.flight!.patch, launchAngle: 90, windSpeed: 0, windDirection: 0, railLength: 1.5 });
  assert.ok(sim.summary.liftoff && sim.summary.maxAltitude > 50);
});

test("invalid geometry is reported", () => {
  const d = starterDesign();
  const body = d.sections[1];
  const has = (x: VehicleDesign, re: RegExp) => assert.ok(validate(x).some((i) => re.test(i.message)), String(re));
  has(updateComponent(d, body.id, { thickness: 1 }), /wall thickness/);
  has(updateComponent(d, body.id, { length: -1 }), /greater than zero/);
  has(updateComponent(d, body.id, { diameter: 0.02 }), /does not fit/);
  const payload = body.children.find((c) => c.kind === "mass")!;
  has(updateComponent(d, payload.id, { position: 0.12 }), /overlaps/);
  assert.equal(analyseDesign(updateComponent(d, body.id, { length: -1 })).flight, null);
});

test("assembly edits keep ids unique and round-trip through JSON", () => {
  const d = starterDesign();
  const body = d.sections[1];
  const twice = duplicateComponent(d, body.id);
  assert.equal(twice.sections.length, 3);
  assert.notEqual(twice.sections[2].id, body.id);
  assert.equal(findComponent(removeComponent(d, body.id), body.id), undefined);
  const added = addComponent(d, "bulkhead", body.id);
  assert.ok("design" in added && findComponent(added.design, added.id));
  assert.deepEqual(parseDesign(JSON.parse(JSON.stringify(d))), d);
  assert.equal(parseDesign({ schema: 1, sections: [{ kind: "rocket" }] }), null);
});

test(".eng import reads header and adds the implicit zero point", () => {
  const m = parseEng("; synthetic test data, not a real motor\nTEST1 29 124 P 0.060 0.110 Acme\n0.1 100\n1.0 80\n1.5 0\n")!;
  assert.equal(m.curve.length, 4);
  close(m.diameter, 0.029, 1e-9);
  assert.equal(parseEng("nonsense"), null);
});
