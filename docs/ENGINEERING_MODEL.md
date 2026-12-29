# Engineering model (Rocket Designer)

All values are SI. `x` is measured from the nose tip, positive aft. Code: `src/vehicle/`.

## Mass properties
- Nose cones, tubes and transitions are thin solids of revolution, sliced 400 times: `dm = rho * pi * (ro^2 - ri^2) dx`, with `ri = ro - wall` (radial wall thickness).
- Inner parts, motor, parachute and masses are uniform cylinders: `I_roll = m/2 (ro^2 + ri^2)`, `I_pitch = m/12 (3(ro^2 + ri^2) + L^2)`.
- Fins are thin trapezoidal plates. Their inertia is approximate.
- Totals use the parallel-axis theorem. Burnout removes the propellant, assumed uniform along the motor.
- A mass override replaces a part's computed mass.
- Glue, paint, hardware and shock cord are not modelled unless added as mass components.

## Centre of pressure (Barrowman)
- Nose and transitions: `CN_a = 2 (A_aft - A_fore)/A_ref`, `X = (A_aft L - V)/(A_aft - A_fore)`.
- Fins (3 or 4): `CN_a = K * 4N (s/d)^2 / (1 + sqrt(1 + (2 Lf/(Cr+Ct))^2))`, `K = 1 + r/(s+r)`.
- `X_fin = m(Cr+2Ct)/(3(Cr+Ct)) + (Cr + Ct - CrCt/(Cr+Ct))/6` from the root leading edge.
- Margin in calibres = `(X_cp - X_cg)/d`, d = largest body diameter.
- Valid for subsonic flight (below about Mach 0.8), small angle of attack, slender rigid bodies. Body lift is neglected.

## Drag (Niskanen, OpenRocket Technical Documentation, 2013, ch. 3)
- Skin friction: `Cf = 1/(1.5 ln Re - 5.6)^2`, roughness-limited `0.032 (Rs/L)^0.2` with Rs = 60 um, times `(1 - 0.1 M^2)`.
- Body factor `1 + 1/(2 fB)`, fin factor `1 + 2t/c`.
- Base `0.12 + 0.13 M^2`. Conical joints `0.8 sin^2(phi)`. Boat tails use a reduced base drag.
- Fin edge and launch lug pressure drag as in the same reference.
- Evaluated at Mach 0.3, sea level. The simulator then applies its own transonic multiplier.
- Not included: angle-of-attack drag, rail buttons, protrusions, supersonic nose wave drag.

## Link to the flight simulator
`dry mass` = burnout mass; `propellant`, `diameter`, `Cd` from the design; `exhaust velocity` = total impulse / propellant mass; thrust curve if imported.
The simulator is a 2-D point-mass model. It is **not** 6-DOF, has no parachute descent and does not use CP or inertia.

## Validation status
`src/vehicle/vehicle.test.ts` checks against closed-form solids, analytic cylinder inertia and a hand-evaluated Barrowman fin.
It has **not** been compared with OpenRocket, RocketPy, wind-tunnel or flight data. Treat every output as an estimate and confirm a design with a second tool before flying it.
