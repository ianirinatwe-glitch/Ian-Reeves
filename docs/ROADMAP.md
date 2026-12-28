# OMEGA audit and roadmap (28 December 2026)

## Audit of the starting point
Stack: React 19, TypeScript, Vite, Express, Firebase Auth/Firestore, Google Drive, Gemini, three.js, Recharts. 49 tests passed, build passed, type check failed.

Retained: RK4 flight solver, ISA atmosphere, transonic drag multiplier, thrust-curve CSV, motor consistency check, Monte Carlo, plots and telemetry export,
saved setups, share links, sign-in, cloud projects, Drive sync, AI optimizer, aero lab, server validation and rate limits.

Problems found:
1. No component model; the simulator used typed-in mass, diameter and Cd.
2. `calculateCFD` CG uses fixed mass fractions, CP and CG are clamped, the fin slope uses span where mid-chord length is required and omits body interference. It also has its own simplified atmosphere. **Still open** (lab only).
3. Wind tunnel stability margin was a hard-coded sine curve. **Fixed.**
4. Blueprint scanner shows invented detections, masses and confidence. **Labelled, still open.**
5. Cloud save reported success when the write failed. **Fixed.**
6. Type check failed (missing React types, no strict mode). **Fixed.**
7. Unused components from the previous interface remain (see README). Kept, not deleted.

## Phases
| Phase | Status |
| --- | --- |
| 1 Audit and preparation | Done |
| 2 Rocket designer and assembly | First version |
| 3 2D / 3D views | First version. Open: internal cutaway, per-part labels, snapping |
| 4 Mass, CG, CP, stability, drag | First version. Open: validation against OpenRocket, lab migrated to `src/vehicle` |
| 5 Flight simulation | Linked to the designer. **Next** |
| 6 Motor database | `.eng` / CSV import only. Open: library, mount fit by class, provenance |
| 7 Optimization lab | Monte Carlo exists. Open: sweeps, sensitivity, comparison, revisions |
| 8 OVA-3D | Open: PDF import, manual calibration and tracing, profile to geometry |
| 9 Projects and reports | Cloud projects store the design. Open: PDF report, component CSV, simulation history |
| 10 Testing and performance | Ongoing |
| 6-DOF | Not started. Do not label the current solver 6-DOF |

## Next steps (Phase 5)
1. Recovery descent: drogue/main deployment events and Cd x area from the parachute parts (`trajectory.ts`, then Monte Carlo and server bounds).
2. Launch altitude, temperature and pressure inputs (offset the ISA model).
3. Feed the drag build-up as Cd(Mach, Re) in place of one constant.
4. Compare three reference rockets with OpenRocket and record the differences as tests.
