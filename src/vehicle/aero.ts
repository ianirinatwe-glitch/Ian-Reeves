/**
 * Subsonic aerodynamic estimates for slender, finned, axisymmetric rockets at small angle of attack.
 *
 * Centre of pressure: Barrowman method. Nose and transitions use the slender-body result
 *   CN_a = 2 (A_aft - A_fore) / A_ref,  X = (A_aft L - V) / (A_aft - A_fore)
 * so every profile is handled from its own volume V. Fins use Barrowman's trapezoidal-fin
 * equations with body interference K = 1 + r / (s + r). Body-tube lift is neglected.
 *
 * Drag: component build-up following S. Niskanen, OpenRocket Technical Documentation (2013), ch. 3.
 * These are estimates, not CFD or wind-tunnel results.
 */
import { aftRadius, foreRadius, layout, outerRadius, profile, referenceDiameter, totalLength } from "./geometry";
import type { FinSet, Section, VehicleDesign } from "./types";

export interface CpContribution { id: string; name: string; cnAlpha: number; x: number }
export interface Stability { cnAlpha: number; cp: number; parts: CpContribution[] }

export function sectionVolume(s: Section, n = 800): number {
  let v = 0;
  const dx = s.length / n;
  for (let i = 0; i < n; i++) {
    const r = outerRadius(s, (i + 0.5) * dx);
    v += Math.PI * r * r * dx;
  }
  return v;
}

export const finMidChord = (f: FinSet) => Math.hypot(f.span, f.sweep + f.tipChord / 2 - f.rootChord / 2);

export function centreOfPressure(design: VehicleDesign): Stability {
  const d = referenceDiameter(design);
  const aRef = (Math.PI * d * d) / 4;
  const parts: CpContribution[] = [];
  if (aRef <= 0) return { cnAlpha: 0, cp: 0, parts };

  for (const p of layout(design)) {
    const c = p.component;
    if (c.kind === "nosecone" || c.kind === "transition") {
      const a1 = Math.PI * foreRadius(c) ** 2;
      const a2 = Math.PI * aftRadius(c) ** 2;
      if (Math.abs(a2 - a1) < 1e-12) continue;
      parts.push({ id: c.id, name: c.name, cnAlpha: (2 * (a2 - a1)) / aRef, x: p.x + (a2 * c.length - sectionVolume(c)) / (a2 - a1) });
    } else if (c.kind === "finset") {
      const { rootChord: cr, tipChord: ct, span: s, sweep: m, count: n } = c;
      if (cr + ct <= 0 || s <= 0) continue;
      const r = outerRadius(p.section, c.position);
      const k = 1 + r / (s + r);
      const cn = (k * 4 * n * (s / d) ** 2) / (1 + Math.sqrt(1 + ((2 * finMidChord(c)) / (cr + ct)) ** 2));
      const x = (m * (cr + 2 * ct)) / (3 * (cr + ct)) + (cr + ct - (cr * ct) / (cr + ct)) / 6;
      parts.push({ id: c.id, name: c.name, cnAlpha: cn, x: p.x + x });
    }
  }
  const cnAlpha = parts.reduce((s, q) => s + q.cnAlpha, 0);
  const cp = cnAlpha !== 0 ? parts.reduce((s, q) => s + q.cnAlpha * q.x, 0) / cnAlpha : 0;
  return { cnAlpha, cp, parts };
}

export interface DragBreakdown {
  mach: number;
  reynolds: number;
  friction: number;
  base: number;
  pressure: number;
  fins: number;
  lugs: number;
  total: number;
  referenceArea: number;
}

const NU = 1.461e-5;       // kinematic viscosity of air, ISA sea level (m^2/s)
const A0 = 340.294;        // speed of sound, ISA sea level (m/s)
const ROUGHNESS = 60e-6;   // regular paint (m)

export function skinFriction(re: number, length: number): number {
  if (re < 1e4) return 1.48e-2;
  const critical = 51 * (ROUGHNESS / length) ** -1.039;
  return re < critical ? 1 / (1.5 * Math.log(re) - 5.6) ** 2 : 0.032 * (ROUGHNESS / length) ** 0.2;
}

export function dragEstimate(design: VehicleDesign, mach = 0.3): DragBreakdown {
  const M = Math.min(0.8, Math.max(0.01, mach));
  const d = referenceDiameter(design);
  const aRef = (Math.PI * d * d) / 4;
  const L = totalLength(design);
  const re = (M * A0 * L) / NU;
  const zero = { mach: M, reynolds: re, friction: 0, base: 0, pressure: 0, fins: 0, lugs: 0, total: 0, referenceArea: aRef };
  if (aRef <= 0 || L <= 0) return zero;

  const stagnation = 0.85 * (1 + M ** 2 / 4 + M ** 4 / 40);
  const baseCd = 0.12 + 0.13 * M * M;
  let wetBody = 0, wetFins = 0, pressure = 0, fins = 0, lugs = 0;

  for (const p of layout(design)) {
    const c = p.component;
    if (c.kind === "nosecone" || c.kind === "bodytube" || c.kind === "transition") {
      const pts = profile(c, 200);
      for (let i = 1; i < pts.length; i++) {
        wetBody += Math.PI * (pts[i].r + pts[i - 1].r) * Math.hypot(pts[i].x - pts[i - 1].x, pts[i].r - pts[i - 1].r);
      }
      const r1 = foreRadius(c), r2 = aftRadius(c);
      const dA = Math.PI * Math.abs(r2 * r2 - r1 * r1);
      if (r2 > r1) {
        // Joint angle at the aft end. Smooth noses are tangent to the body there.
        const slope = c.kind === "nosecone" && c.shape !== "conical" ? 0 : (r2 - r1) / c.length;
        pressure += (0.8 * Math.sin(Math.atan(slope)) ** 2 * dA) / aRef;
      } else if (r2 < r1) {
        const gamma = c.length / (2 * (r1 - r2)); // boat tail
        const k = gamma < 1 ? 1 : gamma < 3 ? (3 - gamma) / 2 : 0;
        pressure += (baseCd * k * dA) / aRef;
      }
    } else if (c.kind === "finset") {
      const { rootChord: cr, tipChord: ct, span: s, thickness: t, count: n } = c;
      if (cr + ct <= 0) continue;
      const taper = ct / cr;
      const mac = (2 / 3) * cr * ((1 + taper + taper * taper) / (1 + taper));
      wetFins += (1 + (2 * t) / mac) * n * (cr + ct) * s; // both faces
      const cosL = s / Math.hypot(s, c.sweep);
      const lead = c.crossSection === "square" ? stagnation : ((1 - M * M) ** -0.417 - 1) * cosL * cosL;
      const trail = c.crossSection === "square" ? baseCd : c.crossSection === "rounded" ? baseCd / 2 : 0;
      fins += ((lead + trail) * n * s * t) / aRef;
    } else if (c.kind === "launchlug") {
      const ro = c.diameter / 2, ri = Math.max(0, ro - c.thickness);
      const ld = c.length / c.diameter;
      const area = Math.PI * (ro * ro - ri * ri * Math.max(0, 1 - ld));
      lugs += (Math.max(1.3 - 0.3 * ld, 1) * stagnation * area) / aRef;
    }
  }

  const cf = skinFriction(re, L) * (1 - 0.1 * M * M);
  const friction = (cf * ((1 + 1 / (2 * (L / d))) * wetBody + wetFins)) / aRef;
  const last = design.sections[design.sections.length - 1];
  const base = (baseCd * Math.PI * aftRadius(last) ** 2) / aRef;
  return { ...zero, friction, base, pressure, fins, lugs, total: friction + base + pressure + fins + lugs };
}
