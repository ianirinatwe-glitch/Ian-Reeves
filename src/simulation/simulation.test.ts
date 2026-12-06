/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

// Run with:  npx tsx --test src/simulation/simulation.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";

import { getDensity, getSpeedOfSound, getTemperature, getPressure, getGravity } from "./atmosphere";
import { getWaveDragFactor, getDragCoefficient } from "./drag";
import { parseThrustCurve, getInstantaneousThrust, getTotalImpulse } from "./propulsion";
import { runSimulation } from "./trajectory";
import { runMonteCarlo, runMonteCarloAsync, createRng } from "./monteCarlo";
import { generateTrajectoryCSV } from "./reporting";
import type { RocketParameters, MonteCarloConfig } from "./types";

const near = (actual: number, expected: number, tol: number, msg = "") =>
  assert.ok(Math.abs(actual - expected) <= tol, `${msg} expected ${expected} ± ${tol}, got ${actual}`);

const sounding: RocketParameters = {
  dryMass: 20,
  propellantMass: 10,
  thrust: 2000,
  exhaustVelocity: 2000,
  burnTime: 10,
  dragCoefficient: 0.45,
  diameter: 0.15,
  launchAngle: 85,
  windSpeed: 3,
  windDirection: 0,
  railLength: 5,
};

const mcConfig: MonteCarloConfig = {
  runs: 40,
  thrustVariation: 5,
  windVariation: 2,
  launchAngleVariation: 1,
  massVariation: 0.5,
  seed: 1234,
};

// ---------------------------------------------------------------- atmosphere

test("ISA reference values", () => {
  near(getTemperature(0), 288.15, 1e-6);
  near(getPressure(0), 101325, 1e-6);
  near(getDensity(0), 1.225, 5e-4);
  near(getSpeedOfSound(0), 340.29, 0.05);
  near(getTemperature(11000), 216.65 - 0.0, 0.2); // geometric vs geopotential offset is tiny
  near(getDensity(11000), 0.3639, 0.003);
  near(getDensity(20000), 0.0889, 0.001);
  near(getDensity(50000), 0.001027, 5e-5);
});

test("atmosphere is monotonic and stays finite", () => {
  let prev = Infinity;
  for (let h = 0; h <= 120000; h += 500) {
    const rho = getDensity(h);
    assert.ok(Number.isFinite(rho) && rho > 0, `rho(${h}) = ${rho}`);
    assert.ok(rho < prev, `density must fall with altitude at ${h}`);
    prev = rho;
  }
});

test("gravity falls with altitude", () => {
  near(getGravity(0), 9.80665, 1e-9);
  assert.ok(getGravity(100000) < getGravity(0));
  near(getGravity(100000), 9.505, 0.01);
});

// ---------------------------------------------------------------------- drag

test("wave-drag factor is continuous with a transonic peak", () => {
  let prev = getWaveDragFactor(0);
  let peakMach = 0;
  let peak = 0;
  for (let m = 0.001; m <= 6; m += 0.001) {
    const f = getWaveDragFactor(m);
    assert.ok(Math.abs(f - prev) < 0.02, `jump of ${f - prev} at Mach ${m.toFixed(3)}`);
    if (f > peak) {
      peak = f;
      peakMach = m;
    }
    prev = f;
  }
  near(peakMach, 1.05, 0.02);
  near(peak, 2.2, 1e-3);
  near(getWaveDragFactor(0.5), 1, 0);
  near(getWaveDragFactor(6), 1.1, 0.01);
  assert.equal(getDragCoefficient(0.4, 1.05, false), 0.4);
});

// ---------------------------------------------------------------- propulsion

test("thrust curve parsing and interpolation", () => {
  const curve = parseThrustCurve("# comment\r\ntime,thrust\r\n0,0\r\n1,100\r\n2;50\r\nbad line\r\n3,-5\r\n");
  assert.equal(curve.length, 4);
  assert.equal(curve[3].thrust, 0, "negative thrust is clamped");
  near(getInstantaneousThrust(0.5, 0, 0, curve), 50, 1e-9);
  near(getInstantaneousThrust(1.5, 0, 0, curve), 75, 1e-9);
  assert.equal(getInstantaneousThrust(3.5, 0, 0, curve), 0);
  assert.equal(getInstantaneousThrust(-1, 0, 0, curve), 0);
  near(getTotalImpulse(curve), 50 + 75 + 25, 1e-9);
  assert.equal(getInstantaneousThrust(2, 5, 300), 300);
  assert.equal(getInstantaneousThrust(6, 5, 300), 0);
});

// ---------------------------------------------------------------- trajectory

test("matches the analytic vacuum-style solution (Cd = 0, vertical)", () => {
  const p: RocketParameters = {
    dryMass: 8,
    propellantMass: 2,
    thrust: 200,
    exhaustVelocity: 500,
    burnTime: 5,
    dragCoefficient: 0,
    diameter: 0.1,
    launchAngle: 90,
    windSpeed: 0,
    windDirection: 0,
    railLength: 1,
  };
  const g = 9.80665;
  const mdot = p.thrust / p.exhaustVelocity;
  const m0 = p.dryMass + p.propellantMass;
  const tb = (p.propellantMass * p.exhaustVelocity) / p.thrust;
  const v = (t: number) => p.exhaustVelocity * Math.log(m0 / (m0 - mdot * t)) - g * t;

  let hBurn = 0;
  const n = 200000;
  for (let i = 0; i < n; i++) hBurn += (0.5 * (v((i * tb) / n) + v(((i + 1) * tb) / n)) * tb) / n;
  const expectedApogee = hBurn + (v(tb) * v(tb)) / (2 * g);

  const sim = runSimulation(p, undefined, false, 0.01);
  near(sim.summary.maxAltitude, expectedApogee, expectedApogee * 0.005, "apogee");
  near(sim.summary.burnoutVelocity, v(tb), 0.5, "burnout velocity");
  near(sim.summary.burnoutAltitude, hBurn, hBurn * 0.01, "burnout altitude");
  near(sim.summary.range, 0, 1e-6, "no wind means no drift");
});

test("results converge as the time step shrinks", () => {
  const coarse = runSimulation(sounding, undefined, true, 0.1).summary.maxAltitude;
  const mid = runSimulation(sounding, undefined, true, 0.02).summary.maxAltitude;
  const fine = runSimulation(sounding, undefined, true, 0.005).summary.maxAltitude;
  assert.ok(Math.abs(mid - fine) / fine < 2e-3, `mid ${mid} vs fine ${fine}`);
  assert.ok(Math.abs(coarse - fine) / fine < 1e-2, `coarse ${coarse} vs fine ${fine}`);
});

test("a normal flight impacts the ground with consistent summary", () => {
  const { summary, telemetry } = runSimulation(sounding);
  assert.equal(summary.hasImpacted, true);
  assert.equal(summary.liftoff, true);
  assert.ok(summary.maxAltitude > 1000, `apogee ${summary.maxAltitude}`);
  assert.ok(summary.apogeeTime > 10 && summary.apogeeTime < summary.flightDuration);
  assert.ok(summary.range > 0);
  assert.ok((summary.impactVelocity ?? 0) > 5, "ballistic descent should hit with real speed");
  assert.ok((summary.railExitVelocity ?? 0) > 15, `rail exit ${summary.railExitVelocity}`);
  assert.ok((summary.thrustToWeight ?? 0) > 5);
  assert.equal(telemetry[telemetry.length - 1].altitude, 0);
  assert.ok(telemetry.every((p) => Number.isFinite(p.altitude) && Number.isFinite(p.velocity)));
  // times are strictly increasing
  for (let i = 1; i < telemetry.length; i++) assert.ok(telemetry[i].time > telemetry[i - 1].time);
  // mass decreases monotonically and ends at dry mass
  for (let i = 1; i < telemetry.length; i++) assert.ok(telemetry[i].mass <= telemetry[i - 1].mass + 1e-9);
  near(telemetry[telemetry.length - 1].mass, sounding.dryMass, 0.01);
});

test("burnout occurs on time and the recorded apogee is the true peak", () => {
  const { summary, telemetry } = runSimulation(sounding);
  const peak = Math.max(...telemetry.map((p) => p.altitude));
  near(peak, summary.maxAltitude, 0.01);
  // Constant thrust: 10 kg at 1 kg/s burns out at t = 10 s, so thrust is gone just after.
  const afterBurn = telemetry.find((p) => p.time > 10.1);
  assert.ok(afterBurn, "telemetry continues past burnout");
  assert.equal(afterBurn!.thrust, 0);
  const beforeBurn = telemetry.find((p) => p.time > 9 && p.time < 9.5);
  assert.ok(beforeBurn && beforeBurn.thrust > 1900);
  assert.ok(summary.burnoutAltitude > 0 && summary.burnoutAltitude < summary.maxAltitude);
  assert.ok(summary.burnoutVelocity > 100);
});

test("supersonic flights report Mach > 1 and heavier drag lowers apogee", () => {
  const fast = runSimulation({ ...sounding, thrust: 6000, burnTime: 3.3, exhaustVelocity: 2000, propellantMass: 10 });
  assert.ok(fast.summary.maxMach > 1, `Mach ${fast.summary.maxMach}`);
  const draggy = runSimulation({ ...sounding, dragCoefficient: 0.9 });
  const sleek = runSimulation({ ...sounding, dragCoefficient: 0.3 });
  assert.ok(draggy.summary.maxAltitude < sleek.summary.maxAltitude);
});

test("wind pushes the rocket downwind; zero wind keeps a vertical flight on the pad axis", () => {
  const still = runSimulation({ ...sounding, launchAngle: 90, windSpeed: 0 });
  near(still.summary.range, 0, 1e-6);
  const pushed = runSimulation({ ...sounding, launchAngle: 90, windSpeed: 8, windDirection: 0 });
  assert.ok(pushed.summary.range > 0, `range ${pushed.summary.range}`);
  const pushedBack = runSimulation({ ...sounding, launchAngle: 90, windSpeed: 8, windDirection: 180 });
  assert.ok(pushedBack.summary.range < 0, `range ${pushedBack.summary.range}`);
});

test("an under-powered rocket never leaves the rail", () => {
  const r = runSimulation({ ...sounding, thrust: 100, exhaustVelocity: 2000, burnTime: 5 });
  assert.equal(r.summary.liftoff, false);
  assert.equal(r.summary.maxAltitude, 0);
  assert.ok(r.summary.flightDuration < 30);
});

test("custom thrust curve is honored", () => {
  const curve = parseThrustCurve("0,0\n0.1,2200\n5,2000\n9.9,1800\n10,0");
  const r = runSimulation(sounding, curve);
  assert.ok(r.summary.maxAltitude > 1000);
  assert.ok(r.telemetry.some((p) => p.thrust > 1900));
});

test("CSV export has a header row and one line per telemetry sample", () => {
  const r = runSimulation(sounding);
  const csv = generateTrajectoryCSV(r);
  const dataLines = csv.split("\n").filter((l) => !l.startsWith("#") && !l.startsWith("Time"));
  assert.equal(dataLines.length, r.telemetry.length);
});

// --------------------------------------------------------------- Monte Carlo

test("Monte Carlo is reproducible for a given seed and differs across seeds", () => {
  const a = runMonteCarlo(sounding, mcConfig);
  const b = runMonteCarlo(sounding, mcConfig);
  assert.deepEqual(a.runs, b.runs);
  const c = runMonteCarlo(sounding, { ...mcConfig, seed: 99 });
  assert.notDeepEqual(a.runs.map((r) => r.apogee), c.runs.map((r) => r.apogee));
});

test("Monte Carlo statistics are internally consistent", () => {
  const r = runMonteCarlo(sounding, mcConfig);
  assert.equal(r.runs.length, 40);
  assert.equal(r.histogram.reduce((s, b) => s + b.count, 0), 40);
  assert.ok(r.stdDevApogee > 0);
  assert.ok(r.confidenceInterval[0] < r.meanApogee && r.meanApogee < r.confidenceInterval[1]);
  const p = r.apogeePercentiles!;
  assert.ok(p.p5 <= p.p50 && p.p50 <= p.p95);
  assert.equal(r.seed, 1234);
});

test("Monte Carlo with zero variation is degenerate and run count is clamped", () => {
  const zero: MonteCarloConfig = { runs: 3, thrustVariation: 0, windVariation: 0, launchAngleVariation: 0, massVariation: 0, seed: 1 };
  const r = runMonteCarlo(sounding, zero);
  assert.equal(r.runs.length, 10, "minimum of 10 runs");
  near(r.stdDevApogee, 0, 1e-9);
  assert.equal(r.histogram.reduce((s, b) => s + b.count, 0), 10);
});

test("async Monte Carlo matches the sync result and reports progress", async () => {
  const progress: number[] = [];
  const asyncResult = await runMonteCarloAsync(sounding, mcConfig, undefined, true, (f) => progress.push(f));
  const syncResult = runMonteCarlo(sounding, mcConfig);
  assert.deepEqual(asyncResult.runs, syncResult.runs);
  assert.equal(progress[progress.length - 1], 1);
});

test("async Monte Carlo can be cancelled", async () => {
  const signal = { aborted: false };
  await assert.rejects(
    runMonteCarloAsync(sounding, { ...mcConfig, runs: 500 }, undefined, true, () => (signal.aborted = true), signal),
    /cancelled/
  );
});

test("seeded RNG is uniform enough and deterministic", () => {
  const r1 = createRng(7);
  const r2 = createRng(7);
  let sum = 0;
  for (let i = 0; i < 10000; i++) {
    const a = r1();
    assert.equal(a, r2());
    assert.ok(a >= 0 && a < 1);
    sum += a;
  }
  near(sum / 10000, 0.5, 0.02);
});
