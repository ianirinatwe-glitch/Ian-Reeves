/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { SimulationResult, MonteCarloResult } from "./types";

const TELEMETRY_HEADERS = [
  "Time (s)",
  "Altitude (m)",
  "Velocity (m/s)",
  "Velocity X (m/s)",
  "Velocity Y (m/s)",
  "Acceleration (m/s^2)",
  "Acceleration X (m/s^2)",
  "Acceleration Y (m/s^2)",
  "Mass (kg)",
  "Mach Number",
  "Downrange Position (m)",
  "Thrust (N)",
  "Atm Density (kg/m^3)",
  "Drag Force (N)",
];

/** CSV text for one simulation, with a commented parameter header. */
export function generateTrajectoryCSV(result: SimulationResult): string {
  const p = result.params;
  const lines = [
    "# OMEGA PROJECT - FLIGHT TRAJECTORY REPORT",
    `# Created: ${new Date().toISOString()}`,
    `# Dry Mass: ${p.dryMass} kg`,
    `# Propellant Mass: ${p.propellantMass} kg`,
    `# Launch Angle: ${p.launchAngle} deg`,
    `# Core Thrust: ${p.thrust} N`,
    `# Wind Speed: ${p.windSpeed} m/s`,
    `# Apogee: ${result.summary.maxAltitude} m at T+${result.summary.apogeeTime} s`,
    "#",
    TELEMETRY_HEADERS.join(","),
  ];

  for (const pt of result.telemetry) {
    lines.push(
      [
        pt.time, pt.altitude, pt.velocity, pt.velocityX, pt.velocityY,
        pt.acceleration, pt.accelerationX, pt.accelerationY, pt.mass, pt.mach,
        pt.downrange, pt.thrust, pt.density, pt.dragForce,
      ].join(",")
    );
  }
  return lines.join("\n");
}

/** CSV text for a Monte Carlo analysis. */
export function generateMonteCarloCSV(result: MonteCarloResult): string {
  const lines = [
    "# OMEGA PROJECT - MONTE CARLO RELIABILITY ANALYSIS",
    `# Calculated: ${new Date().toISOString()}`,
    `# Sample Count (N): ${result.runs.length}`,
    ...(result.seed !== undefined ? [`# Seed: ${result.seed}`] : []),
    `# Mean Apogee Altitude: ${result.meanApogee} m`,
    `# Std Deviation: ${result.stdDevApogee} m`,
    `# 95% Interval: [${result.confidenceInterval[0]}, ${result.confidenceInterval[1]}] m`,
    "#",
    ["Run ID", "Apogee Altitude (m)", "Max Velocity (m/s)", "Impact Range (m)", "Flight Duration (s)"].join(","),
  ];

  for (const run of result.runs) {
    lines.push([run.runId, run.apogee, run.maxVelocity, run.range, run.duration].join(","));
  }
  return lines.join("\n");
}

/** Compact JSON export of the summary and inputs (for sharing or archiving). */
export function generateSummaryJSON(result: SimulationResult, monteCarlo?: MonteCarloResult | null): string {
  return JSON.stringify(
    {
      generated: new Date().toISOString(),
      parameters: result.params,
      summary: result.summary,
      monteCarlo: monteCarlo
        ? {
            samples: monteCarlo.runs.length,
            seed: monteCarlo.seed,
            meanApogee: monteCarlo.meanApogee,
            stdDevApogee: monteCarlo.stdDevApogee,
            confidenceInterval95: monteCarlo.confidenceInterval,
            apogeePercentiles: monteCarlo.apogeePercentiles,
            meanRange: monteCarlo.meanRange,
            stdDevRange: monteCarlo.stdDevRange,
          }
        : undefined,
    },
    null,
    2
  );
}

/** Triggers a browser download of text content. */
export function downloadBlob(content: string, filename: string, mimeType: string = "text/csv"): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.setAttribute("download", filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
