/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

// Run with:  npx tsx --test src/ui/chartUtils.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import { niceTicks, formatTick, nearestIndex, decimate, linear, linePath } from "./chartUtils";

test("niceTicks covers the range with round steps", () => {
  const t = niceTicks(0, 6329, 5);
  assert.deepEqual(t.ticks, [0, 1000, 2000, 3000, 4000, 5000, 6000, 7000]);
  assert.ok(t.min <= 0 && t.max >= 6329);

  const n = niceTicks(-3.2, 8.7, 5);
  assert.ok(n.ticks.includes(0));
  assert.ok(n.min <= -3.2 && n.max >= 8.7);
  for (let i = 1; i < n.ticks.length; i++) assert.ok(n.ticks[i] > n.ticks[i - 1]);
});

test("niceTicks handles degenerate and non-finite ranges", () => {
  const same = niceTicks(5, 5);
  assert.ok(same.min < 5 && same.max > 5);
  const zero = niceTicks(0, 0);
  assert.ok(zero.min < 0 && zero.max > 0);
  assert.deepEqual(niceTicks(NaN, 1).ticks, [0, 1]);
  const small = niceTicks(0, 0.0004);
  assert.ok(small.ticks.length >= 2 && small.ticks.every(Number.isFinite));
});

test("formatTick is compact", () => {
  assert.equal(formatTick(0), "0");
  assert.equal(formatTick(250), "250");
  assert.equal(formatTick(2500), "2,500");
  assert.equal(formatTick(12000), "12k");
  assert.equal(formatTick(3_400_000), "3.4M");
  assert.equal(formatTick(0.25), "0.25");
  assert.equal(formatTick(-1500), "-1,500");
});

test("nearestIndex finds the closest sample", () => {
  const xs = [0, 1, 2, 4, 8];
  assert.equal(nearestIndex(xs, -5), 0);
  assert.equal(nearestIndex(xs, 1.4), 1);
  assert.equal(nearestIndex(xs, 3.1), 3);
  assert.equal(nearestIndex(xs, 6.1), 4);
  assert.equal(nearestIndex(xs, 100), 4);
  assert.equal(nearestIndex([], 1), -1);
  assert.equal(nearestIndex([7], 1), 0);
});

test("decimate keeps endpoints and length", () => {
  const items = Array.from({ length: 1000 }, (_, i) => i);
  const d = decimate(items, 100);
  assert.equal(d.length, 100);
  assert.equal(d[0], 0);
  assert.equal(d[99], 999);
  assert.equal(decimate([1, 2, 3], 100).length, 3);
});

test("linear scale and path", () => {
  const s = linear([0, 10], [100, 200]);
  assert.equal(s(0), 100);
  assert.equal(s(5), 150);
  assert.equal(linear([3, 3], [0, 10])(3), 0, "zero-width domain does not divide by zero");
  assert.equal(linePath([]), "");
  assert.equal(linePath([[0, 0], [1.234, 5.678]]), "M0.00,0.00L1.23,5.68");
});
