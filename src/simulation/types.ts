/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

// Key parameters for simulation
export interface RocketParameters {
  dryMass: number;          // kg
  propellantMass: number;   // kg
  thrust: number;           // N (default constant thrust)
  exhaustVelocity: number;  // m/s
  burnTime: number;         // s
  dragCoefficient: number; // Dimensionless (C_d,0)
  diameter: number;         // m
  launchAngle: number;      // degrees from horizontal
  windSpeed: number;        // m/s
  windDirection: number;    // degrees (wind source angle, 0 = blowing right-to-left etc.)
  railLength: number;       // m (launch guide rail)
}

// Single telemetry snapshot in time
export interface TelemetryPoint {
  time: number;          // s
  altitude: number;      // m
  velocity: number;      // m/s
  velocityX: number;     // m/s
  velocityY: number;     // m/s
  acceleration: number;  // m/s^2
  accelerationX: number; // m/s^2
  accelerationY: number; // m/s^2
  mass: number;          // kg
  mach: number;          // Mach number
  downrange: number;     // m
  thrust: number;        // N
  density: number;       // kg/m^3
  dragForce: number;     // N
}

// Summary statistics of flight simulation
export interface FlightSummary {
  maxAltitude: number;      // m (Apogee)
  apogeeTime: number;       // s
  maxVelocity: number;      // m/s
  maxAcceleration: number;  // m/s^2
  maxMach: number;          // Mach
  flightDuration: number;   // s
  range: number;            // m (impact distance)
  burnoutAltitude: number;  // m
  burnoutVelocity: number;  // m/s
  hasImpacted: boolean;
}

// Full simulation output
export interface SimulationResult {
  telemetry: TelemetryPoint[];
  summary: FlightSummary;
  params: RocketParameters;
  thrustCurveName?: string;
}

// For custom thrust curves
export interface ThrustCurvePoint {
  time: number;
  thrust: number;
}

// Monte Carlo configuration and results
export interface MonteCarloConfig {
  runs: number;
  thrustVariation: number;       // percent (e.g., 5 for +/- 5%)
  windVariation: number;         // m/s (standard deviation)
  launchAngleVariation: number;  // degrees (standard deviation)
  massVariation: number;         // kg (dry mass standard deviation)
}

export interface MonteCarloSummaryPoint {
  runId: number;
  apogee: number;
  maxVelocity: number;
  range: number;
  duration: number;
}

export interface HistogramBin {
  binMin: number;
  binMax: number;
  binLabel: string;
  count: number;
}

export interface MonteCarloResult {
  runs: MonteCarloSummaryPoint[];
  meanApogee: number;
  stdDevApogee: number;
  confidenceInterval: [number, number]; // 95% Confidence Interval [min, max]
  histogram: HistogramBin[];
}

// Integration hooks for future modules
export interface ExtensionFeature {
  id: string;
  name: string;
  status: "placeholder" | "integrated";
  description: string;
}
