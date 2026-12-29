# OMEGA Flight Suite

Browser-based rocket flight analysis: trajectory simulation, propulsion modeling, Monte Carlo
dispersion, an aerodynamics lab and Gemini-backed design advice.

## Run it

```bash
npm install
cp .env.example .env     # add GEMINI_API_KEY to enable the AI features
npm run dev              # http://localhost:3000
npm test                 # 60 unit tests (physics, server validation, chart math)
npm run build && node dist/server.cjs
```

## What it does

| Area | Notes |
| --- | --- |
| Rocket designer | Component assembly with 2-D and 3-D views, mass, CG, CP, stability and drag estimates, motor import, STL/OBJ/glTF export. See `docs/`. |
| Vehicle inputs | Live: every change re-runs the flight in a few milliseconds. Typed values are validated and clamped. |
| Motor check | Detects when thrust, burn time, exhaust velocity and propellant disagree (dead propellant, early cutoff) and offers one-click fixes. |
| Overview | Apogee, speed, g-load, range, thrust-to-weight, flight timeline and an engineering review of warnings. |
| Plots / Data | Eight charts with hover and keyboard inspection; paged telemetry table; CSV, JSON and print export. |
| Monte Carlo | Seeded (reproducible), cancellable, with progress. Flags results as stale when inputs change. |
| Aero lab | CFD, wind tunnel, nose cone optimizer and blueprint scanner (loaded on demand). |
| AI optimizer | Server-side Gemini call with validation, rate limits and an hourly budget. |
| Account | Optional Firebase sign-in and cloud projects. The app works fully without it. |
| Sharing | "Share link" encodes the vehicle into the URL. Saved setups live in local storage. |

## Physics model (`src/simulation`)

- 2-D point-mass flight, fourth-order Runge-Kutta, fixed step split exactly at burnout.
- ISA 1976 atmosphere to 84.8 km (density, pressure, temperature, speed of sound) and gravity that falls with altitude.
- Drag measured against the **air-relative** velocity (wind is included), with a continuous transonic drag rise.
- 1-D rail phase, then free flight. Thrust follows the velocity vector. Ballistic descent (no recovery system).
- Impact found by interpolating the final step.

Tests compare the solver against the analytic rocket-equation solution (drag off), check ISA reference values,
confirm convergence as the step shrinks, and verify Monte Carlo reproducibility.

The flight solver's known simplifications: no stability or pitch dynamics, no Earth rotation, no parachute, constant wind.

## Server (`server.ts`, `server/`)

- Request validation with explicit numeric bounds; images are identified by file signature, not by the declared type.
- Per-IP rate limits, plus a global hourly cap so a public deployment cannot drain the Gemini quota.
- Optional sign-in requirement (`REQUIRE_AUTH=true`) using Firebase ID tokens.
- Provider errors are logged server-side only; the browser gets short, safe messages.
- Security headers, JSON-only errors, and configurable CORS.

See `.env.example` for all settings.

## Layout

```
server.ts            Express app (routes, middleware)
server/              config, validation, rate limits, Gemini client, auth
src/simulation/      pure physics and statistics (no React)
src/vehicle/         component model, mass, stability, drag (no React)
src/designer/        rocket designer UI
src/workstation/     state hook and the app's panels
src/ui/              design system, SVG charts
src/components/      aerodynamics lab, auth and dashboard (existing modules)
```

## Files no longer used

These came from the previous interface and are not imported anywhere now; they can be deleted:
`components/AerospaceReports.tsx`, `CosmicBackground.tsx`, `ExtensionHookCard.tsx`, `HistogramChart.tsx`,
`LandingView.tsx`, `NASA_HUD_Card.tsx`, `NumericInput.tsx`, `TelemetryTerminal.tsx`, `TrajectoryCharts.tsx`.
