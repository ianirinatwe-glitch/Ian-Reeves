/** Builds three.js solids from the same geometry functions used by the analysis. */
import * as THREE from "three";
import { layout, outerRadius, profile, type PlacedComponent } from "../vehicle/geometry";
import type { Section, VehicleDesign } from "../vehicle/types";

/** Solid of revolution about +X (nose at the origin) with outer and inner walls. */
function revolve(outer: { x: number; r: number }[], inner: { x: number; r: number }[]): THREE.BufferGeometry {
  const pts = [...outer, ...[...inner].reverse(), outer[0]].map((p) => new THREE.Vector2(p.r, p.x));
  const g = new THREE.LatheGeometry(pts, 64);
  g.rotateZ(-Math.PI / 2); // lathe axis +Y becomes +X
  return g;
}

function sectionGeometry(s: Section): THREE.BufferGeometry {
  const outer = profile(s, 64);
  return revolve(outer, outer.map((p) => ({ x: p.x, r: Math.max(0, p.r - s.thickness) })));
}

const tubeGeometry = (length: number, ro: number, ri: number) =>
  revolve([{ x: 0, r: ro }, { x: length, r: ro }], [{ x: 0, r: Math.max(0, ri) }, { x: length, r: Math.max(0, ri) }]);

export interface SolidPart { id: string; name: string; external: boolean; kind: string; order: number; geometry: THREE.BufferGeometry }

function partGeometry(p: PlacedComponent): THREE.BufferGeometry[] {
  const c = p.component;
  switch (c.kind) {
    case "nosecone":
    case "bodytube":
    case "transition":
      return [sectionGeometry(c).translate(p.x, 0, 0)];
    case "finset": {
      const r = outerRadius(p.section, c.position);
      const shape = new THREE.Shape([
        new THREE.Vector2(0, r),
        new THREE.Vector2(c.sweep, r + c.span),
        new THREE.Vector2(c.sweep + c.tipChord, r + c.span),
        new THREE.Vector2(c.rootChord, r),
      ]);
      return Array.from({ length: c.count }, (_, i) =>
        new THREE.ExtrudeGeometry(shape, { depth: c.thickness, bevelEnabled: false })
          .translate(p.x, 0, -c.thickness / 2)
          .rotateX((i * 2 * Math.PI) / c.count));
    }
    case "launchlug": {
      const ro = c.diameter / 2;
      return [tubeGeometry(c.length, ro, ro - c.thickness).translate(p.x, -(outerRadius(p.section, c.position) + ro), 0)];
    }
    case "innertube":
    case "coupler":
    case "bulkhead":
      return [tubeGeometry(c.length, c.diameter / 2, c.diameter / 2 - c.thickness).translate(p.x, 0, 0)];
    case "parachute":
    case "mass":
    case "motor":
      return [tubeGeometry(c.length, c.diameter / 2, 0).translate(p.x, 0, 0)];
  }
}

export function buildSolids(design: VehicleDesign): SolidPart[] {
  return layout(design).flatMap((p, order) =>
    partGeometry(p).map((geometry) => ({
      id: p.component.id,
      name: p.component.name,
      kind: p.component.kind,
      order,
      external: ["nosecone", "bodytube", "transition", "finset", "launchlug"].includes(p.component.kind),
      geometry,
    })));
}
