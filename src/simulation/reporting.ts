/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { SimulationResult, MonteCarloResult } from "./types";

/**
 * Generates a standard formatted CSV content string from a single simulation result.
 *
 * @param result Simulation output
 * @returns Formatted CSV file text
 */
export function generateTrajectoryCSV(result: SimulationResult): string {
  const headers = [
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

  const lines = [
    "# OMEGA PROJECT - FLIGHT TRAJECTORY REPORT",
    `# Created: ${new Date().toISOString()}`,
    `# Dry Mass: ${result.params.dryMass} kg`,
    `# Propellant Mass: ${result.params.propellantMass} kg`,
    `# Launch Angle: ${result.params.launchAngle} deg`,
    `# Core Thrust: ${result.params.thrust} N`,
    `# Wind Speed: ${result.params.windSpeed} m/s`,
    "#",
    headers.join(","),
  ];

  for (const pt of result.telemetry) {
    const row = [
      pt.time,
      pt.altitude,
      pt.velocity,
      pt.velocityX,
      pt.velocityY,
      pt.acceleration,
      pt.accelerationX,
      pt.accelerationY,
      pt.mass,
      pt.mach,
      pt.downrange,
      pt.thrust,
      pt.density,
      pt.dragForce,
    ];
    lines.push(row.map(v => v.toString()).join(","));
  }

  return lines.join("\n");
}

/**
 * Generates a formatted CSV text from Monte Carlo reliability analysis runs.
 *
 * @param result Monte Carlo outputs
 * @returns Formatted CSV text
 */
export function generateMonteCarloCSV(result: MonteCarloResult): string {
  const headers = ["Run ID", "Apogee Altitude (m)", "Max Velocity (m/s)", "Impact Range (m)", "Flight Duration (s)"];

  const lines = [
    "# OMEGA PROJECT - MONTE CARLO RELIABILITY ANALYSIS",
    `# Calculated: ${new Date().toISOString()}`,
    `# Sample Count (N): ${result.runs.length}`,
    `# Mean Apogee Altitude: ${result.meanApogee} m`,
    `# Std Deviation: ${result.stdDevApogee} m`,
    `# 95% Confidence Interval: [${result.confidenceInterval[0]}, ${result.confidenceInterval[1]}] m`,
    "#",
    headers.join(","),
  ];

  for (const run of result.runs) {
    const row = [run.runId, run.apogee, run.maxVelocity, run.range, run.duration];
    lines.push(row.map(v => v.toString()).join(","));
  }

  return lines.join("\n");
}

/**
 * Utility to trigger browser-native downloads of generated text strings.
 *
 * @param content Text payload content
 * @param filename Goal filesystem name
 * @param mimeType Mime category header (defaults to text/csv)
 */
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
