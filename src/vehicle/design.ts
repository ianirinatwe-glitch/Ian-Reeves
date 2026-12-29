/** Assembly editing (pure functions), a starter vehicle and safe serialisation. */
import type { BodyTube, Component, Kind, Part, Section, VehicleDesign } from "./types";

export const newId = () => Math.random().toString(36).slice(2, 10);

export const KIND_LABEL: Record<Kind, string> = {
  nosecone: "Nose cone", bodytube: "Body tube", transition: "Transition", finset: "Fin set",
  innertube: "Motor mount / inner tube", coupler: "Tube coupler", bulkhead: "Bulkhead", launchlug: "Launch lug",
  parachute: "Parachute", mass: "Mass / payload", motor: "Motor",
};

export const isSection = (c: Component): c is Section => c.kind === "nosecone" || c.kind === "bodytube" || c.kind === "transition";

/** Which parts a component can hold. */
export function allowedChildren(kind: Kind): Kind[] {
  const inside: Kind[] = ["innertube", "coupler", "bulkhead", "parachute", "mass", "motor"];
  if (kind === "bodytube") return ["finset", "launchlug", ...inside];
  if (kind === "nosecone" || kind === "transition") return ["bulkhead", "mass", "coupler"];
  if (kind === "innertube" || kind === "coupler") return ["motor", "mass"];
  return [];
}

/** A new component sized to suit the body diameter `d`. */
export function createComponent(kind: Kind, d = 0.066): Component {
  const base = { id: newId(), name: KIND_LABEL[kind] };
  const inner = d * 0.95;
  switch (kind) {
    case "nosecone": return { ...base, kind, shape: "ogive", length: d * 4, diameter: d, thickness: 0.002, material: "polystyrene", children: [] };
    case "bodytube": return { ...base, kind, length: d * 6, diameter: d, thickness: 0.0012, material: "cardboard", children: [] };
    case "transition": return { ...base, kind, length: d, foreDiameter: d, aftDiameter: d * 0.75, thickness: 0.002, material: "polystyrene", children: [] };
    case "finset": return { ...base, kind, position: 0, count: 3, rootChord: d * 1.8, tipChord: d * 0.8, span: d, sweep: d * 0.9, thickness: 0.003, crossSection: "rounded", material: "plywood" };
    case "innertube": return { ...base, kind, position: 0, length: d * 2.5, diameter: Math.min(inner, 0.031), thickness: 0.001, material: "cardboard", children: [] };
    case "coupler": return { ...base, kind, position: 0, length: d * 1.5, diameter: inner, thickness: 0.0012, material: "cardboard", children: [] };
    case "bulkhead": return { ...base, kind, position: 0, length: 0.004, diameter: inner, thickness: inner / 2, material: "plywood", children: [] };
    case "launchlug": return { ...base, kind, position: 0, length: 0.04, diameter: 0.008, thickness: 0.0005, material: "cardboard" };
    case "parachute": return { ...base, kind, position: 0, length: d, diameter: d * 0.85, canopyDiameter: d * 7, mass: 0.03 };
    case "mass": return { ...base, kind, position: 0, category: "payload", length: d, diameter: d * 0.8, mass: 0.1 };
    case "motor": return { ...base, kind, name: "Custom motor (estimate)", position: 0, manufacturer: "", source: "estimate", length: 0.124, diameter: 0.029, casingMass: 0.05, propellantMass: 0.06, averageThrust: 80, burnTime: 1.5 };
  }
}

/** A mid-power starting point. The motor values are illustrative estimates, not a commercial motor. */
export function starterDesign(): VehicleDesign {
  const make = <T extends Component>(kind: Kind, patch: Record<string, unknown>) => ({ ...createComponent(kind), ...patch }) as T;
  const motor = make<Part>("motor", { position: 0.051 });
  const mount = make<Part>("innertube", { name: "Motor mount", position: 0.42, length: 0.18, diameter: 0.031, children: [motor] });
  const body = make<BodyTube>("bodytube", {
    length: 0.6,
    children: [
      make("finset", { position: 0.47, rootChord: 0.12, tipChord: 0.055, span: 0.065, sweep: 0.06 }),
      make("launchlug", { position: 0.3 }),
      make("parachute", { position: 0.12, length: 0.08, diameter: 0.055, canopyDiameter: 0.45 }),
      make("mass", { name: "Payload", position: 0.02, length: 0.08, diameter: 0.055, mass: 0.12 }),
      mount,
    ],
  });
  return { schema: 1, name: "New rocket", sections: [make<Section>("nosecone", { length: 0.25 }), body] };
}

type Fn = (list: Component[], index: number) => Component[];

/** Applies `fn` to the sibling list holding `id`, returning a new tree. */
function edit(design: VehicleDesign, id: string, fn: Fn): VehicleDesign {
  const walk = (list: Component[]): Component[] => {
    const i = list.findIndex((c) => c.id === id);
    if (i >= 0) return fn(list, i);
    return list.map((c) => ("children" in c ? ({ ...c, children: walk(c.children) } as Component) : c));
  };
  return { ...design, sections: walk(design.sections) as Section[] };
}

export function findComponent(design: VehicleDesign, id: string): Component | undefined {
  const walk = (list: Component[]): Component | undefined => {
    for (const c of list) {
      if (c.id === id) return c;
      const hit = "children" in c ? walk(c.children) : undefined;
      if (hit) return hit;
    }
  };
  return walk(design.sections);
}

export const updateComponent = (d: VehicleDesign, id: string, patch: Record<string, unknown>) =>
  edit(d, id, (l, i) => l.map((c, j) => (j === i ? ({ ...c, ...patch } as Component) : c)));

export const removeComponent = (d: VehicleDesign, id: string) => edit(d, id, (l, i) => l.filter((_, j) => j !== i));

export const moveComponent = (d: VehicleDesign, id: string, step: -1 | 1) =>
  edit(d, id, (l, i) => {
    const j = i + step;
    if (j < 0 || j >= l.length) return l;
    const next = [...l];
    [next[i], next[j]] = [next[j], next[i]];
    return next;
  });

const reId = (c: Component): Component =>
  ({ ...c, id: newId(), ...("children" in c ? { children: c.children.map((x) => reId(x) as Part) } : {}) }) as Component;

export const duplicateComponent = (d: VehicleDesign, id: string) =>
  edit(d, id, (l, i) => [...l.slice(0, i + 1), { ...reId(l[i]), name: `${l[i].name} copy` } as Component, ...l.slice(i + 1)]);

/** Sections go after the selected section; parts go inside the selection, or beside it. */
export function addComponent(d: VehicleDesign, kind: Kind, selectedId: string | null): { design: VehicleDesign; id: string } | { error: string } {
  const selected = selectedId ? findComponent(d, selectedId) : undefined;
  const sectionIndex = selected ? d.sections.findIndex((s) => s.id === selected.id || findComponent({ ...d, sections: [s] }, selected.id)) : -1;
  const host = d.sections[sectionIndex] ?? d.sections[d.sections.length - 1];
  const diameter = !host ? 0.066 : host.kind === "transition" ? host.aftDiameter : host.diameter;
  const made = createComponent(kind, diameter);

  if (isSection(made)) {
    const at = kind === "nosecone" ? 0 : sectionIndex >= 0 ? sectionIndex + 1 : d.sections.length;
    if (kind === "nosecone" && d.sections.some((s) => s.kind === "nosecone")) return { error: "The design already has a nose cone." };
    const sections = [...d.sections];
    sections.splice(at, 0, made);
    return { design: { ...d, sections }, id: made.id };
  }

  const target =
    selected && allowedChildren(selected.kind).includes(kind)
      ? selected
      : [host, ...[...d.sections].reverse()].find((s) => s && allowedChildren(s.kind).includes(kind));
  if (!target || !("children" in target)) return { error: `Add a body tube before adding a ${KIND_LABEL[kind].toLowerCase()}.` };
  const room = Math.max(0, target.length - ("length" in made ? made.length : (made as { rootChord: number }).rootChord));
  (made as Part).position = kind === "finset" || kind === "motor" ? room : 0;
  return { design: edit(d, target.id, (l, i) => l.map((c, j) => (j === i ? ({ ...c, children: [...(c as BodyTube).children, made] } as Component) : c))), id: made.id };
}

/** Validates the structure of untrusted JSON (files, cloud projects, local storage). */
export function parseDesign(raw: unknown): VehicleDesign | null {
  const src = raw as VehicleDesign | null;
  if (!src || typeof src !== "object" || src.schema !== 1 || !Array.isArray(src.sections) || src.sections.length > 30) return null;
  let count = 0;
  const clean = (item: unknown, allowed: Kind[]): Component | null => {
    const c = item as Record<string, unknown> | null;
    if (!c || typeof c !== "object" || !allowed.includes(c.kind as Kind) || ++count > 200) return null;
    const template = createComponent(c.kind as Kind) as unknown as Record<string, unknown>;
    const out: Record<string, unknown> = { ...template };
    for (const [key, fallback] of Object.entries(template)) {
      if (key === "children" || key === "kind") continue;
      const v = c[key];
      if (typeof v === typeof fallback && (typeof v !== "number" || Number.isFinite(v))) out[key] = typeof v === "string" ? v.slice(0, 80) : v;
    }
    if (typeof c.massOverride === "number" && Number.isFinite(c.massOverride)) out.massOverride = c.massOverride;
    if (c.kind === "motor" && Array.isArray(c.thrustCurve)) {
      const curve = (c.thrustCurve as { time: number; thrust: number }[])
        .filter((p) => Number.isFinite(p?.time) && Number.isFinite(p?.thrust) && p.time >= 0 && p.thrust >= 0)
        .slice(0, 2000)
        .sort((a, b) => a.time - b.time);
      if (curve.length > 1) out.thrustCurve = curve;
    }
    if ("children" in template) {
      const kids = Array.isArray(c.children) ? c.children : [];
      const parsed = kids.map((k) => clean(k, allowedChildren(c.kind as Kind)));
      if (parsed.some((k) => !k)) return null;
      out.children = parsed;
    }
    return out as unknown as Component;
  };
  const sections = src.sections.map((s) => clean(s, ["nosecone", "bodytube", "transition"]));
  if (sections.some((s) => !s)) return null;
  const design: VehicleDesign = { schema: 1, name: String(src.name ?? "Rocket").slice(0, 80), sections: sections as Section[] };
  if (typeof src.cdOverride === "number" && src.cdOverride >= 0 && src.cdOverride <= 3) design.cdOverride = src.cdOverride;
  return design;
}
