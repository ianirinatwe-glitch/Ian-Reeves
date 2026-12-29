/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  RocketParameters,
  MonteCarloConfig,
  MonteCarloResult,
  MonteCarloSummaryPoint,
  HistogramBin,
  Percentiles,
  ThrustCurvePoint,
} from "./types";
import { runSimulation } from "./trajectory";

/** Time step used for Monte Carlo flights (RK4 keeps this accurate). */
const MC_TIME_STEP = 0.05;
const MIN_RUNS = 10;
const MAX_RUNS = 2000;
const HISTOGRAM_BINS = 10;

/** Deterministic 32-bit PRNG (mulberry32). Returns numbers in [0, 1). */
export function createRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Gaussian sample via Box-Muller. Pass a seeded `rng` for reproducibility. */
export function randomNormal(mean: number, stdDev: number, rng: () => number = Math.random): number {
  let u = 0;
  let v = 0;
  while (u === 0) u = rng();
  while (v === 0) v = rng();
  const z = Math.sqrt(-2.0 * Math.log(u)) * Math.cos(2.0 * Math.PI * v);
  return mean + z * stdDev;
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const idx = clamp(p, 0, 1) * (sorted.length - 1);
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (idx - lo);
}

function percentiles(values: number[]): Percentiles {
  const sorted = [...values].sort((a, b) => a - b);
  return {
    p5: Math.round(percentile(sorted, 0.05) * 100) / 100,
    p50: Math.round(percentile(sorted, 0.5) * 100) / 100,
    p95: Math.round(percentile(sorted, 0.95) * 100) / 100,
  };
}

function meanOf(values: number[]): number {
  return values.reduce((s, v) => s + v, 0) / values.length;
}

function stdDevOf(values: number[], mean: number): number {
  if (values.length < 2) return 0;
  return Math.sqrt(values.reduce((s, v) => s + (v - mean) ** 2, 0) / (values.length - 1));
}

function buildHistogram(values: number[]): HistogramBin[] {
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min;
  const width = span === 0 ? 10 : span / HISTOGRAM_BINS;

  const bins: HistogramBin[] = Array.from({ length: HISTOGRAM_BINS }, (_, b) => {
    const binMin = min + b * width;
    const binMax = binMin + width;
    return {
      binMin: Math.round(binMin * 100) / 100,
      binMax: Math.round(binMax * 100) / 100,
      binLabel: `${Math.round(binMin)}m - ${Math.round(binMax)}m`,
      count: 0,
    };
  });

  for (const v of values) {
    const idx = clamp(Math.floor((v - min) / width), 0, HISTOGRAM_BINS - 1);
    bins[idx].count++;
  }
  return bins;
}

/** Builds the perturbed parameters and thrust curve for one run. */
function samplePerturbation(
  nominal: RocketParameters,
  config: MonteCarloConfig,
  curve: ThrustCurvePoint[] | undefined,
  rng: () => number
): { params: RocketParameters; curve?: ThrustCurvePoint[] } {
  const thrustScale = Math.max(0.1, randomNormal(1, config.thrustVariation / 100, rng));

  return {
    params: {
      ...nominal,
      thrust: nominal.thrust * thrustScale,
      // The floor keeps samples positive without raising the mass of very small rockets.
      dryMass: Math.max(Math.min(0.1, nominal.dryMass / 2), randomNormal(nominal.dryMass, config.massVariation, rng)),
      launchAngle: clamp(randomNormal(nominal.launchAngle, config.launchAngleVariation, rng), 1, 90),
      windSpeed: Math.max(0, randomNormal(nominal.windSpeed, config.windVariation, rng)),
      windDirection: randomNormal(nominal.windDirection, config.windDirectionVariation ?? 0, rng),
    },
    curve:
      curve && curve.length > 0
        ? curve.map((p) => ({ time: p.time, thrust: p.thrust * thrustScale }))
        : undefined,
  };
}

function aggregate(points: MonteCarloSummaryPoint[], seed: number): MonteCarloResult {
  const apogees = points.map((p) => p.apogee);
  const ranges = points.map((p) => p.range);
  const meanApogee = meanOf(apogees);
  const stdApogee = stdDevOf(apogees, meanApogee);
  const meanRange = meanOf(ranges);
  const apogeeP = percentiles(apogees);

  return {
    runs: points,
    meanApogee: Math.round(meanApogee * 100) / 100,
    stdDevApogee: Math.round(stdApogee * 100) / 100,
    // Empirical 95% interval (2.5th - 97.5th percentile) instead of assuming normality.
    confidenceInterval: [
      Math.round(percentile([...apogees].sort((a, b) => a - b), 0.025) * 100) / 100,
      Math.round(percentile([...apogees].sort((a, b) => a - b), 0.975) * 100) / 100,
    ],
    histogram: buildHistogram(apogees),
    meanRange: Math.round(meanRange * 100) / 100,
    stdDevRange: Math.round(stdDevOf(ranges, meanRange) * 100) / 100,
    apogeePercentiles: apogeeP,
    rangePercentiles: percentiles(ranges),
    seed,
  };
}

function resolveRuns(config: MonteCarloConfig): number {
  return Math.round(clamp(config.runs, MIN_RUNS, MAX_RUNS));
}

function resolveSeed(config: MonteCarloConfig): number {
  return config.seed !== undefined && Number.isFinite(config.seed)
    ? config.seed >>> 0
    : Math.floor(Math.random() * 4294967296);
}

/**
 * Runs a Monte Carlo dispersion analysis synchronously.
 * Pass `config.seed` for reproducible results.
 */
export function runMonteCarlo(
  nominalParams: RocketParameters,
  config: MonteCarloConfig,
  thrustCurve?: ThrustCurvePoint[],
  useWaveDrag: boolean = true
): MonteCarloResult {
  const runs = resolveRuns(config);
  const seed = resolveSeed(config);
  const rng = createRng(seed);
  const points: MonteCarloSummaryPoint[] = [];

  for (let i = 1; i <= runs; i++) {
    const { params, curve } = samplePerturbation(nominalParams, config, thrustCurve, rng);
    const sim = runSimulation(params, curve, useWaveDrag, MC_TIME_STEP);
    points.push({
      runId: i,
      apogee: sim.summary.maxAltitude,
      maxVelocity: sim.summary.maxVelocity,
      range: sim.summary.range,
      duration: sim.summary.flightDuration,
    });
  }

  return aggregate(points, seed);
}

/**
 * Same analysis as `runMonteCarlo`, but yields to the event loop between batches so
 * the UI stays responsive, reports progress (0-1) and can be cancelled.
 */
export async function runMonteCarloAsync(
  nominalParams: RocketParameters,
  config: MonteCarloConfig,
  thrustCurve?: ThrustCurvePoint[],
  useWaveDrag: boolean = true,
  onProgress?: (fraction: number) => void,
  signal?: { aborted: boolean }
): Promise<MonteCarloResult> {
  const runs = resolveRuns(config);
  const seed = resolveSeed(config);
  const rng = createRng(seed);
  const points: MonteCarloSummaryPoint[] = [];
  const batch = 10;

  for (let i = 1; i <= runs; i++) {
    const { params, curve } = samplePerturbation(nominalParams, config, thrustCurve, rng);
    const sim = runSimulation(params, curve, useWaveDrag, MC_TIME_STEP);
    points.push({
      runId: i,
      apogee: sim.summary.maxAltitude,
      maxVelocity: sim.summary.maxVelocity,
      range: sim.summary.range,
      duration: sim.summary.flightDuration,
    });

    if (i % batch === 0 || i === runs) {
      onProgress?.(i / runs);
      if (signal?.aborted) throw new Error("Monte Carlo cancelled");
      await new Promise<void>((resolve) => setTimeout(resolve, 0));
    }
  }

  return aggregate(points, seed);
}
