/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

/** Rocket design and environment inputs. All values are SI unless noted. */
export interface RocketParameters {
  dryMass: number;          // kg
  propellantMass: number;   // kg
  thrust: number;           // N (nominal constant thrust, ignored when a thrust curve is supplied)
  exhaustVelocity: number;  // m/s (effective exhaust velocity; mass flow = thrust / Ve)
  burnTime: number;         // s (constant-thrust cutoff, ignored when a thrust curve is supplied)
  dragCoefficient: number;  // dimensionless subsonic Cd
  diameter: number;         // m
  launchAngle: number;      // degrees from horizontal (90 = vertical)
  windSpeed: number;        // m/s
  windDirection: number;    // degrees, direction the wind blows TOWARDS (0 = +X downrange)
  railLength: number;       // m (launch guide rail)
}

/** One telemetry sample. */
export interface TelemetryPoint {
  time: number;          // s
  altitude: number;      // m
  velocity: number;      // m/s (ground-relative speed)
  velocityX: number;     // m/s
  velocityY: number;     // m/s
  acceleration: number;  // m/s^2 (coordinate acceleration magnitude)
  accelerationX: number; // m/s^2
  accelerationY: number; // m/s^2
  mass: number;          // kg
  mach: number;          // Mach number based on airspeed
  downrange: number;     // m
  thrust: number;        // N
  density: number;       // kg/m^3
  dragForce: number;     // N
}

/** Summary statistics of a flight. */
export interface FlightSummary {
  maxAltitude: number;      // m (apogee)
  apogeeTime: number;       // s
  maxVelocity: number;      // m/s
  maxAcceleration: number;  // m/s^2
  maxMach: number;          // Mach
  flightDuration: number;   // s
  range: number;            // m (impact distance)
  burnoutAltitude: number;  // m
  burnoutVelocity: number;  // m/s
  hasImpacted: boolean;
  /** False when the vehicle never left the launch rail (thrust-to-weight too low). */
  liftoff?: boolean;
  /** Speed when leaving the rail (m/s). Common safety criterion: >= ~15-20 m/s. */
  railExitVelocity?: number;
  /** Ground-relative speed at ground impact (m/s). */
  impactVelocity?: number;
  /** Peak dynamic pressure (Pa) and when it occurred (s). */
  maxDynamicPressure?: number;
  maxDynamicPressureTime?: number;
  /** Peak thrust-to-weight ratio at liftoff mass. */
  thrustToWeight?: number;
}

export interface SimulationResult {
  telemetry: TelemetryPoint[];
  summary: FlightSummary;
  params: RocketParameters;
  thrustCurveName?: string;
}

export interface ThrustCurvePoint {
  time: number;
  thrust: number;
}

/** Optional numerical settings for the solver. */
export interface SimulationOptions {
  useWaveDrag?: boolean;
  /** Integration step (s). Default 0.02. */
  timeStep?: number;
  /** Hard stop for the simulated clock (s). Default 1800. */
  maxTime?: number;
  /** Minimum seconds between recorded telemetry samples. Default 0.05. */
  recordInterval?: number;
}

export interface MonteCarloConfig {
  runs: number;
  thrustVariation: number;       // percent, 1-sigma (e.g. 5 = 5%)
  windVariation: number;         // m/s, 1-sigma of wind speed
  launchAngleVariation: number;  // degrees, 1-sigma
  massVariation: number;         // kg, 1-sigma of dry mass
  /** Optional 1-sigma wind-direction scatter (degrees). */
  windDirectionVariation?: number;
  /** Optional seed for reproducible runs. */
  seed?: number;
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

export interface Percentiles {
  p5: number;
  p50: number;
  p95: number;
}

export interface MonteCarloResult {
  runs: MonteCarloSummaryPoint[];
  meanApogee: number;
  stdDevApogee: number;
  confidenceInterval: [number, number]; // 95% interval of the apogee distribution
  histogram: HistogramBin[];
  /** Extra statistics (optional so older saved results still load). */
  meanRange?: number;
  stdDevRange?: number;
  apogeePercentiles?: Percentiles;
  rangePercentiles?: Percentiles;
  seed?: number;
}

export interface ExtensionFeature {
  id: string;
  name: string;
  status: "placeholder" | "integrated";
  description: string;
}
