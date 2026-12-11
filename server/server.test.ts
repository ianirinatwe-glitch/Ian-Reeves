/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

// Run with:  npx tsx --test server/server.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";

import { parseBlueprintRequest, parseOptimizeRequest, MAX_PROMPT_LENGTH } from "./validation";
import { HourlyBudget, SlidingWindowLimiter } from "./rateLimit";
import { buildOptimizePrompt } from "./prompts";

const goodParams = {
  dryMass: 20, propellantMass: 10, thrust: 2000, exhaustVelocity: 2000, burnTime: 10,
  dragCoefficient: 0.45, diameter: 0.15, launchAngle: 85, windSpeed: 3, windDirection: 0, railLength: 5,
};
const goodSummary = {
  maxAltitude: 6329, apogeeTime: 34.9, maxVelocity: 451, maxMach: 1.37,
  maxAcceleration: 66.5, range: 2495, flightDuration: 77.6,
};

// 1x1 PNG
const PNG_B64 =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==";

/* --------------------------------------------------------------- optimize */

test("accepts a valid optimize request", () => {
  const r = parseOptimizeRequest({ params: goodParams, summary: goodSummary, customPrompt: "  save mass  " });
  assert.ok(r.ok);
  assert.equal(r.value.customPrompt, "save mass");
  assert.equal(r.value.params.thrust, 2000);
});

test("optional summary fields pass through when valid", () => {
  const r = parseOptimizeRequest({ params: goodParams, summary: { ...goodSummary, railExitVelocity: 24, thrustToWeight: 6.8 } });
  assert.ok(r.ok);
  assert.equal(r.value.summary.railExitVelocity, 24);
  assert.equal(r.value.customPrompt, "");
});

test("rejects missing, non-numeric and out-of-range values", () => {
  assert.equal(parseOptimizeRequest(null).ok, false);
  assert.equal(parseOptimizeRequest([]).ok, false);
  assert.equal(parseOptimizeRequest({ params: goodParams }).ok, false);
  assert.equal(parseOptimizeRequest({ summary: goodSummary }).ok, false);

  const bad = (patch: object) => parseOptimizeRequest({ params: { ...goodParams, ...patch }, summary: goodSummary });
  assert.equal(bad({ dryMass: "20" }).ok, false, "strings are not numbers");
  assert.equal(bad({ dryMass: NaN }).ok, false);
  assert.equal(bad({ dryMass: Infinity }).ok, false);
  assert.equal(bad({ launchAngle: 120 }).ok, false);
  assert.equal(bad({ diameter: 0 }).ok, false);
  assert.equal(bad({ thrust: -1 }).ok, false);

  const { dryMass: _omit, ...missing } = goodParams;
  const r = parseOptimizeRequest({ params: missing, summary: goodSummary });
  assert.ok("error" in r);
  assert.match(r.error, /dryMass/);
});

test("limits custom prompt length and type", () => {
  assert.equal(parseOptimizeRequest({ params: goodParams, summary: goodSummary, customPrompt: "x".repeat(MAX_PROMPT_LENGTH + 1) }).ok, false);
  assert.equal(parseOptimizeRequest({ params: goodParams, summary: goodSummary, customPrompt: 42 }).ok, false);
  assert.ok(parseOptimizeRequest({ params: goodParams, summary: goodSummary, customPrompt: "x".repeat(MAX_PROMPT_LENGTH) }).ok);
});

test("unknown fields are dropped from the validated value", () => {
  const r = parseOptimizeRequest({ params: { ...goodParams, evil: "x" }, summary: { ...goodSummary, __proto__: { polluted: 1 } } });
  assert.ok(r.ok);
  assert.equal("evil" in r.value.params, false);
  assert.equal(({} as Record<string, unknown>).polluted, undefined);
});

/* -------------------------------------------------------------- blueprint */

test("accepts a real PNG (raw or data URL) and reports the detected type", () => {
  const raw = parseBlueprintRequest({ imageBase64: PNG_B64, mimeType: "image/jpeg" });
  assert.ok(raw.ok);
  assert.equal(raw.value.mimeType, "image/png", "type comes from file bytes, not the client");

  const dataUrl = parseBlueprintRequest({ imageBase64: `data:image/png;base64,${PNG_B64}` });
  assert.ok(dataUrl.ok);
  assert.equal(dataUrl.value.imageBase64, PNG_B64);
});

test("rejects non-images, bad base64, empty and oversized payloads", () => {
  assert.equal(parseBlueprintRequest({}).ok, false);
  assert.equal(parseBlueprintRequest({ imageBase64: "" }).ok, false);
  assert.equal(parseBlueprintRequest({ imageBase64: "not base64!!" }).ok, false);
  // valid base64 of plain text, not an image
  assert.equal(parseBlueprintRequest({ imageBase64: Buffer.from("<script>alert(1)</script>").toString("base64") }).ok, false);
  // an SVG is intentionally not allowed
  assert.equal(parseBlueprintRequest({ imageBase64: Buffer.from("<svg xmlns='http://www.w3.org/2000/svg'/>").toString("base64") }).ok, false);
  const huge = "iVBORw0KGgo" + "A".repeat(12 * 1024 * 1024);
  const r = parseBlueprintRequest({ imageBase64: huge });
  assert.ok("error" in r);
  assert.match(r.error, /too large/);
});

test("detects JPEG and WebP signatures", () => {
  const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46, 0x49, 0x46, 0, 1]).toString("base64");
  const j = parseBlueprintRequest({ imageBase64: jpeg });
  assert.ok(j.ok);
  assert.equal(j.value.mimeType, "image/jpeg");

  const webp = Buffer.concat([Buffer.from("RIFF"), Buffer.from([0, 0, 0, 0]), Buffer.from("WEBPVP8 ")]).toString("base64");
  const w = parseBlueprintRequest({ imageBase64: webp });
  assert.ok(w.ok);
  assert.equal(w.value.mimeType, "image/webp");
});

/* ------------------------------------------------------------ rate limits */

test("sliding window limiter blocks after the limit and recovers", () => {
  const limiter = new SlidingWindowLimiter(3, 1000);
  const t0 = 1_000_000;
  assert.deepEqual([0, 1, 2].map((i) => limiter.hit("a", t0 + i).allowed), [true, true, true]);
  const blocked = limiter.hit("a", t0 + 10);
  assert.equal(blocked.allowed, false);
  assert.equal(blocked.remaining, 0);
  assert.ok(blocked.retryAfterSeconds >= 1);
  assert.equal(limiter.hit("b", t0 + 10).allowed, true, "keys are independent");
  assert.equal(limiter.hit("a", t0 + 1500).allowed, true, "window slides");
});

test("limiter memory stays bounded", () => {
  const limiter = new SlidingWindowLimiter(1, 1000, 50);
  for (let i = 0; i < 500; i++) limiter.hit(`ip-${i}`, 1_000_000 + i);
  // no assertion on internals: it must simply keep working after hitting the key cap
  assert.equal(limiter.hit("fresh", 2_000_000).allowed, true);
});

test("hourly budget caps and refills", () => {
  const budget = new HourlyBudget(2);
  const t0 = 5_000_000;
  assert.ok(budget.tryConsume(t0));
  assert.ok(budget.tryConsume(t0 + 1));
  assert.equal(budget.tryConsume(t0 + 2), false);
  assert.ok(budget.tryConsume(t0 + 3_600_001), "old calls expire after an hour");
});

/* ---------------------------------------------------------------- prompts */

test("prompt contains the numbers and the user's priorities", () => {
  const r = parseOptimizeRequest({ params: goodParams, summary: goodSummary, customPrompt: "Maximize range" });
  assert.ok(r.ok);
  const text = buildOptimizePrompt(r.value);
  assert.match(text, /6329 m at T\+34\.9 s/);
  assert.match(text, /Mach 1\.37/);
  assert.match(text, /Maximize range/);
  assert.match(text, /Rail exit velocity: n\/a/);
});

test("prompt falls back to a default goal", () => {
  const r = parseOptimizeRequest({ params: goodParams, summary: goodSummary });
  assert.ok(r.ok);
  assert.match(buildOptimizePrompt(r.value), /maximize apogee/);
});
