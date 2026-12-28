/**
 * Mass, centre of gravity and moments of inertia.
 * Shells are sliced into thin annuli (radial wall thickness); cylinders use the closed-form results.
 * Fins are treated as thin plates, so their inertia is approximate.
 */
import { density } from "./materials";
import { layout, outerRadius, type PlacedComponent } from "./geometry";
import type { Section, VehicleDesign } from "./types";

export interface MassElement {
  mass: number;
  /** CG from the nose tip (m). */
  x: number;
  /** Own inertia about the body axis, and about a transverse axis through its own CG (kg m^2). */
  iRoll: number;
  iPitch: number;
}
export interface ComponentMass extends MassElement { id: string; name: string }
export interface MassProperties {
  mass: number;
  cg: number;
  iRoll: number;
  iPitch: number;
}
export interface VehicleMass {
  liftoff: MassProperties;
  burnout: MassProperties;
  propellant: number;
  payload: number;
  components: ComponentMass[];
}

const cylinder = (mass: number, x0: number, length: number, ro: number, ri = 0): MassElement => ({
  mass,
  x: x0 + length / 2,
  iRoll: (mass / 2) * (ro * ro + ri * ri),
  iPitch: (mass / 12) * (3 * (ro * ro + ri * ri) + length * length),
});

function shell(s: Section, x0: number, rho: number, n = 400): MassElement {
  const dx = s.length / n;
  let m = 0, mx = 0, mxx = 0, roll = 0, own = 0;
  for (let i = 0; i < n; i++) {
    const x = (i + 0.5) * dx;
    const ro = outerRadius(s, x);
    const ri = Math.max(0, ro - s.thickness);
    const dm = rho * Math.PI * (ro * ro - ri * ri) * dx;
    const q = ro ** 4 - ri ** 4;
    m += dm;
    mx += dm * x;
    mxx += dm * x * x;
    roll += (rho * Math.PI * q * dx) / 2;
    own += (rho * Math.PI * q * dx) / 4;
  }
  const c = m > 0 ? mx / m : s.length / 2;
  return { mass: m, x: x0 + c, iRoll: roll, iPitch: own + mxx - m * c * c };
}

/** Structural element for one placed component. Motors return casing only. */
function element(p: PlacedComponent): MassElement {
  const c = p.component;
  switch (c.kind) {
    case "nosecone":
    case "bodytube":
    case "transition":
      return shell(c, p.x, density(c.material));
    case "innertube":
    case "coupler":
    case "bulkhead":
    case "launchlug": {
      const ro = c.diameter / 2;
      const ri = Math.max(0, ro - c.thickness);
      const e = cylinder(density(c.material) * Math.PI * (ro * ro - ri * ri) * c.length, p.x, c.length, ro, ri);
      if (c.kind === "launchlug") {
        const offset = outerRadius(p.section, c.position) + ro;
        e.iRoll += e.mass * offset * offset;
      }
      return e;
    }
    case "finset": {
      const { rootChord: cr, tipChord: ct, span: s, sweep: m } = c;
      const one = density(c.material) * ((cr + ct) / 2) * s * c.thickness;
      const sum = Math.max(1e-9, cr + ct);
      const xBar = (m * (cr + 2 * ct) + cr * cr + cr * ct + ct * ct) / (3 * sum);
      const yBar = (s * (cr + 2 * ct)) / (3 * sum);
      const arm = outerRadius(p.section, c.position) + yBar;
      const mass = one * c.count;
      const iRoll = mass * (arm * arm + (s * s) / 18);
      return { mass, x: p.x + xBar, iRoll, iPitch: iRoll / 2 + (mass * cr * cr) / 18 };
    }
    case "parachute":
    case "mass":
      return cylinder(c.mass, p.x, c.length, c.diameter / 2);
    case "motor":
      return cylinder(c.casingMass, p.x, c.length, c.diameter / 2);
  }
}

function combine(elements: MassElement[]): MassProperties {
  const mass = elements.reduce((s, e) => s + e.mass, 0);
  const cg = mass > 0 ? elements.reduce((s, e) => s + e.mass * e.x, 0) / mass : 0;
  return {
    mass,
    cg,
    iRoll: elements.reduce((s, e) => s + e.iRoll, 0),
    iPitch: elements.reduce((s, e) => s + e.iPitch + e.mass * (e.x - cg) ** 2, 0),
  };
}

export function massProperties(design: VehicleDesign): VehicleMass {
  const components: ComponentMass[] = [];
  const dry: MassElement[] = [];
  const grain: MassElement[] = [];
  let propellant = 0;
  let payload = 0;

  for (const p of layout(design)) {
    const c = p.component;
    let e = element(p);
    if (c.massOverride !== undefined && c.massOverride >= 0) {
      const k = e.mass > 0 ? c.massOverride / e.mass : 0;
      e = { mass: c.massOverride, x: e.x, iRoll: e.iRoll * k, iPitch: e.iPitch * k };
    }
    dry.push(e);
    let listed = e;
    if (c.kind === "motor") {
      const g = cylinder(c.propellantMass, p.x, c.length, c.diameter / 2);
      grain.push(g);
      propellant += c.propellantMass;
      const both = combine([e, g]);
      listed = { mass: both.mass, x: both.cg, iRoll: both.iRoll, iPitch: both.iPitch };
    }
    if (c.kind === "mass" && c.category === "payload") payload += e.mass;
    components.push({ id: c.id, name: c.name, ...listed });
  }
  return { liftoff: combine([...dry, ...grain]), burnout: combine(dry), propellant, payload, components };
}
