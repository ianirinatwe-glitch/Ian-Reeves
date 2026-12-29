import { defaultMassVariation } from "./presets";
/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

// Run with:  npx tsx --test src/workstation/workstation.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";

import { analyzeMotor, motorClass } from "../simulation/motor";
import { runSimulation } from "../simulation/trajectory";
import { parseThrustCurve } from "../simulation/propulsion";
import { PRESETS } from "./presets";
import { assessFlight, flightEvents } from "./analysis";

const near = (a: number, b: number, tol: number) =>
  assert.ok(Math.abs(a - b) <= tol, `expected ${b} ± ${tol}, got ${a}`);

test("every built-in preset has a consistent motor", () => {
  for (const [key, preset] of Object.entries(PRESETS)) {
    const m = analyzeMotor(preset.params);
    assert.equal(m.status, "consistent", `${key}: ${JSON.stringify(m)}`);
    assert.equal(m.fixes.length, 0);
    assert.ok(m.thrustToWeight > 2, `${key} TWR ${m.thrustToWeight}`);
  }
});

test("class M sounding rocket really is class M", () => {
  const m = analyzeMotor(PRESETS.sounding.params);
  near(m.totalImpulse, 6300, 1);
  assert.equal(motorClass(m.totalImpulse), "M");
  near(m.specificImpulse, 224.3, 0.2);
});

test("detects dead propellant and offers working fixes", () => {
  const p = { ...PRESETS.sounding.params, propellantMass: 10 };
  const m = analyzeMotor(p);
  assert.equal(m.status, "unburned");
  near(m.propellantBurned, 2.864, 0.01);
  near(m.propellantUnburned, 7.136, 0.01);
  assert.equal(m.fixes.length, 3);
  // every proposed fix must actually make the motor consistent
  for (const fix of m.fixes) {
    const fixed = analyzeMotor({ ...p, ...fix.patch });
    assert.equal(fixed.status, "consistent", `${fix.label} -> ${fixed.status}`);
  }
});

test("detects propellant that runs out early", () => {
  const p = { ...PRESETS.sounding.params, propellantMass: 1 };
  const m = analyzeMotor(p);
  assert.equal(m.status, "truncated");
  near(m.depletionTime, 1.57, 0.01);
  near(m.effectiveBurnTime, 1.57, 0.01);
  for (const fix of m.fixes) {
    assert.equal(analyzeMotor({ ...p, ...fix.patch }).status, "consistent", fix.label);
  }
});

test("works with thrust curves", () => {
  const curve = parseThrustCurve("0,0\n0.2,350\n0.5,1200\n1,1500\n2,1450\n3,1200\n4,500\n4.5,0");
  const m = analyzeMotor({ ...PRESETS.sounding.params, propellantMass: 5 }, curve);
  assert.ok(m.totalImpulse > 4000 && m.totalImpulse < 7000);
  assert.equal(m.status, "unburned");
  assert.equal(m.effectiveBurnTime, 4.5);
  assert.ok(m.thrustToWeight > 5);
});

test("motor classes", () => {
  assert.equal(motorClass(2.5), "A");
  assert.equal(motorClass(10), "C");
  assert.equal(motorClass(40), "E");
  assert.equal(motorClass(0), "-");
});

test("assessFlight: healthy preset gives no critical findings", () => {
  const p = PRESETS.sounding.params;
  const sim = runSimulation(p);
  const findings = assessFlight(sim.summary, p, { useWaveDrag: true });
  assert.ok(findings.every((f) => f.severity !== "critical"), JSON.stringify(findings));
  assert.ok(findings.some((f) => f.id === "ballistic-descent"));
});

test("assessFlight: reports no-liftoff as critical and stops", () => {
  const p = { ...PRESETS.sounding.params, thrust: 100 };
  const sim = runSimulation(p);
  const findings = assessFlight(sim.summary, p, { useWaveDrag: true });
  assert.equal(findings.length, 1);
  assert.equal(findings[0].severity, "critical");
});

test("assessFlight: dead propellant and wave-drag warnings", () => {
  const p = { ...PRESETS.sounding.params, propellantMass: 10, thrust: 6000, burnTime: 4.5, exhaustVelocity: 2200 };
  const sim = runSimulation(p, undefined, false);
  const findings = assessFlight(sim.summary, p, { useWaveDrag: false });
  assert.ok(findings.some((f) => f.id === "no-wave-drag"), JSON.stringify(findings.map((f) => f.id)));
  const sorted = findings.map((f) => f.severity);
  assert.deepEqual(sorted, [...sorted].sort((a, b) => ["critical", "warning", "info"].indexOf(a) - ["critical", "warning", "info"].indexOf(b)));
});

test("flight events are time-ordered and complete", () => {
  const p = PRESETS.sounding.params;
  const sim = runSimulation(p);
  const events = flightEvents(sim.summary, 4.5);
  assert.deepEqual(events.map((e) => e.id), ["ignition", "rail", "maxq", "burnout", "apogee", "impact"]);
  for (let i = 1; i < events.length; i++) assert.ok(events[i].time >= events[i - 1].time);
});

test("default Monte Carlo mass scatter scales with small vehicles", () => {
  assert.equal(defaultMassVariation(0.25), 0.013);
  assert.equal(defaultMassVariation(12.5), 0.6);
  assert.equal(defaultMassVariation(450), 0.6);
});
