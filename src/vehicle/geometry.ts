/** Shape functions shared by mass properties, aerodynamics, the 2D view, the 3D view and mesh export. */
import type { Component, Section, VehicleDesign, Part, NoseShape } from "./types";

export function noseRadius(shape: NoseShape, x: number, length: number, radius: number): number {
  if (length <= 0 || radius <= 0) return 0;
  const u = Math.min(1, Math.max(0, x / length));
  switch (shape) {
    case "conical":
      return radius * u;
    case "elliptical":
      return radius * Math.sqrt(Math.max(0, 1 - (1 - u) * (1 - u)));
    case "vonkarman": {
      const t = Math.acos(1 - 2 * u);
      return (radius / Math.sqrt(Math.PI)) * Math.sqrt(Math.max(0, t - Math.sin(2 * t) / 2));
    }
    case "ogive": {
      // Tangent ogive; only defined for length >= radius (validated elsewhere).
      const L = Math.max(length, radius);
      const rho = (radius * radius + L * L) / (2 * radius);
      const dx = L - u * L;
      return Math.max(0, Math.sqrt(Math.max(0, rho * rho - dx * dx)) + radius - rho);
    }
  }
}

/** Outer radius of a section at distance x from its front. */
export function outerRadius(s: Section, x: number): number {
  if (s.kind === "nosecone") return noseRadius(s.shape, x, s.length, s.diameter / 2);
  if (s.kind === "bodytube") return s.diameter / 2;
  const u = s.length > 0 ? Math.min(1, Math.max(0, x / s.length)) : 0;
  return (s.foreDiameter + (s.aftDiameter - s.foreDiameter) * u) / 2;
}

export const foreRadius = (s: Section) => (s.kind === "nosecone" ? 0 : outerRadius(s, 0));
export const aftRadius = (s: Section) => outerRadius(s, s.length);

/** Sampled outer profile. Samples cluster near the front, where nose curvature is high. */
export function profile(s: Section, n = 48): { x: number; r: number }[] {
  return Array.from({ length: n + 1 }, (_, i) => {
    const u = s.kind === "nosecone" ? (i / n) ** 2 : i / n;
    return { x: u * s.length, r: outerRadius(s, u * s.length) };
  });
}

export interface PlacedComponent {
  component: Component;
  /** Absolute position of the front face from the nose tip. */
  x: number;
  length: number;
  section: Section;
  parent: Component | null;
}

export const componentLength = (c: Component): number => (c.kind === "finset" ? Math.max(c.rootChord, c.sweep + c.tipChord) : c.length);

/** Flattens the assembly tree with absolute positions. */
export function layout(design: VehicleDesign): PlacedComponent[] {
  const out: PlacedComponent[] = [];
  let x = 0;
  for (const section of design.sections) {
    out.push({ component: section, x, length: section.length, section, parent: null });
    const walk = (parts: Part[], parent: Component, px: number) => {
      for (const p of parts) {
        const cx = px + p.position;
        out.push({ component: p, x: cx, length: componentLength(p), section, parent });
        if ("children" in p) walk(p.children, p, cx);
      }
    };
    walk(section.children, section, x);
    x += section.length;
  }
  return out;
}

export const totalLength = (d: VehicleDesign) => d.sections.reduce((s, c) => s + c.length, 0);
export const referenceDiameter = (d: VehicleDesign) =>
  2 * d.sections.reduce((m, s) => Math.max(m, foreRadius(s), aftRadius(s)), 0);
