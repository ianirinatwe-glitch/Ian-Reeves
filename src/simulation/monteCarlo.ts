/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { RocketParameters, MonteCarloConfig, MonteCarloResult, MonteCarloSummaryPoint, HistogramBin, ThrustCurvePoint } from "./types";
import { runSimulation } from "./trajectory";

/**
 * Generates a random variable following a Gaussian (Normal) Distribution
 * using the Box-Muller transform.
 *
 * @param mean Mathematical expectation
 * @param stdDev Standard deviation (sigma)
 */
export function randomNormal(mean: number, stdDev: number): number {
  let u = 0, v = 0;
  while (u === 0) u = Math.random(); // Converting [0,1) to (0,1)
  while (v === 0) v = Math.random();
  const z = Math.sqrt(-2.0 * Math.log(u)) * Math.cos(2.0 * Math.PI * v);
  return mean + z * stdDev;
}

/**
 * Runs a multi-flight Monte Carlo simulation to evaluate rocket landing accuracy & reliability.
 *
 * @param nominalParams The baseline, perfect parameters
 * @param config Variations settings
 * @param thrustCurve Optional nominal thrust curve points
 * @param useWaveDrag Option to use wave-drag coefficients
 * @returns Statistical results aggregation
 */
export function runMonteCarlo(
  nominalParams: RocketParameters,
  config: MonteCarloConfig,
  thrustCurve?: ThrustCurvePoint[],
  useWaveDrag: boolean = true
): MonteCarloResult {
  const summaryPoints: MonteCarloSummaryPoint[] = [];
  const runsCount = Math.max(10, Math.min(config.runs, 1000)); // Cap between 10 and 1000 for client safety

  for (let i = 1; i <= runsCount; i++) {
    // 1. Randomize parameters based on standard deviations
    // Thrust variation: config.thrustVariation is a percentage standard deviation (e.g., 5 means 5% standard dev)
    const thrustScale = Math.max(0.1, randomNormal(1.0, config.thrustVariation / 100));
    
    // Create perturbed thrust curve if it exists, otherwise perturb standard thrust
    let perturbedCurve: ThrustCurvePoint[] | undefined;
    if (thrustCurve && thrustCurve.length > 0) {
      perturbedCurve = thrustCurve.map(pt => ({
        time: pt.time,
        thrust: pt.thrust * thrustScale,
      }));
    }

    const dryMassPerturbed = Math.max(1.0, randomNormal(nominalParams.dryMass, config.massVariation));
    const launchAnglePerturbed = Math.max(0, Math.min(90, randomNormal(nominalParams.launchAngle, config.launchAngleVariation)));
    const windSpeedPerturbed = Math.max(0, randomNormal(nominalParams.windSpeed, config.windVariation));

    const perturbedParams: RocketParameters = {
      ...nominalParams,
      thrust: nominalParams.thrust * thrustScale,
      dryMass: dryMassPerturbed,
      launchAngle: launchAnglePerturbed,
      windSpeed: windSpeedPerturbed,
    };

    // 2. Run simulation
    // Using a slightly coarser time step for parallel performance in Monte Carlo (0.1s is plenty accurate)
    const sim = runSimulation(perturbedParams, perturbedCurve, useWaveDrag, 0.1);

    summaryPoints.push({
      runId: i,
      apogee: sim.summary.maxAltitude,
      maxVelocity: sim.summary.maxVelocity,
      range: sim.summary.range,
      duration: sim.summary.flightDuration,
    });
  }

  // 3. Statistical computations
  const apogees = summaryPoints.map(p => p.apogee);
  const totalRuns = apogees.length;

  // Mean
  const sumApogees = apogees.reduce((sum, val) => sum + val, 0);
  const meanApogee = sumApogees / totalRuns;

  // Standard Deviation
  let varianceApogee = 0;
  if (totalRuns > 1) {
    const sumSqDiffs = apogees.reduce((sum, val) => sum + Math.pow(val - meanApogee, 2), 0);
    varianceApogee = sumSqDiffs / (totalRuns - 1);
  }
  const stdDevApogee = Math.sqrt(varianceApogee);

  // Confidence Intervals (95% standard normal interval: mean +/- 1.96 * sigma)
  const confidenceInterval: [number, number] = [
    parseFloat((meanApogee - 1.96 * stdDevApogee).toFixed(2)),
    parseFloat((meanApogee + 1.96 * stdDevApogee).toFixed(2)),
  ];

  // 4. Generate Histogram Bins
  // Create 10 bins span between minimum and maximum apogees
  const minApogee = Math.min(...apogees);
  const maxApogee = Math.max(...apogees);
  const span = maxApogee - minApogee;
  const binCount = 10;
  const histogram: HistogramBin[] = [];

  const binWidth = span === 0 ? 10.0 : span / binCount;

  for (let b = 0; b < binCount; b++) {
    const binMin = minApogee + b * binWidth;
    const binMax = binMin + binWidth;
    const label = `${Math.round(binMin)}m - ${Math.round(binMax)}m`;

    histogram.push({
      binMin: parseFloat(binMin.toFixed(2)),
      binMax: parseFloat(binMax.toFixed(2)),
      binLabel: label,
      count: 0,
    });
  }

  // Populate Bins
  for (const apogee of apogees) {
    let placed = false;
    for (let b = 0; b < binCount; b++) {
      const bin = histogram[b];
      
      // Handle the absolute upper boundary inclusive in the last bin
      if (apogee >= bin.binMin && (apogee < bin.binMax || (b === binCount - 1 && apogee <= bin.binMax + 1e-4))) {
        bin.count++;
        placed = true;
        break;
      }
    }
    // Safeguard edge case
    if (!placed && histogram.length > 0) {
      if (apogee <= minApogee) {
        histogram[0].count++;
      } else {
        histogram[histogram.length - 1].count++;
      }
    }
  }

  return {
    runs: summaryPoints,
    meanApogee: parseFloat(meanApogee.toFixed(2)),
    stdDevApogee: parseFloat(stdDevApogee.toFixed(2)),
    confidenceInterval,
    histogram,
  };
}
