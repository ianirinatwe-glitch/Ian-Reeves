/** Component-based vehicle model. SI units throughout. x = 0 at the nose tip, positive aft. */
import type { ThrustCurvePoint } from "../simulation/types";

export type NoseShape = "conical" | "ogive" | "elliptical" | "vonkarman";
export type FinSection = "square" | "rounded" | "airfoil";

interface Base {
  id: string;
  name: string;
  /** Replaces the computed mass when set (kg), e.g. a weighed part. */
  massOverride?: number;
}
/** External sections, stacked nose to tail. */
export interface NoseCone extends Base { kind: "nosecone"; shape: NoseShape; length: number; diameter: number; thickness: number; material: string; children: Part[] }
export interface BodyTube extends Base { kind: "bodytube"; length: number; diameter: number; thickness: number; material: string; children: Part[] }
export interface Transition extends Base { kind: "transition"; length: number; foreDiameter: number; aftDiameter: number; thickness: number; material: string; children: Part[] }
export type Section = NoseCone | BodyTube | Transition;

/** Parts attached to a section. `position` = distance of the part's front from its parent's front. */
interface Placed extends Base { position: number }
export interface FinSet extends Placed { kind: "finset"; count: number; rootChord: number; tipChord: number; span: number; sweep: number; thickness: number; crossSection: FinSection; material: string }
/** Inner tube (motor mount), coupler or bulkhead. A bulkhead is a tube whose wall fills the radius. */
export interface InnerTube extends Placed { kind: "innertube" | "coupler" | "bulkhead"; length: number; diameter: number; thickness: number; material: string; children: Part[] }
export interface LaunchLug extends Placed { kind: "launchlug"; length: number; diameter: number; thickness: number; material: string }
export interface Parachute extends Placed { kind: "parachute"; length: number; diameter: number; canopyDiameter: number; mass: number }
export interface MassItem extends Placed { kind: "mass"; category: "payload" | "avionics" | "other"; length: number; diameter: number; mass: number }
export interface Motor extends Placed {
  kind: "motor";
  manufacturer: string;
  /** Where the numbers came from. OMEGA ships no manufacturer-verified data. */
  source: "estimate" | "imported";
  length: number;
  diameter: number;
  /** Case, nozzle and hardware without propellant (kg). */
  casingMass: number;
  propellantMass: number;
  /** Used only when there is no thrust curve. */
  averageThrust: number;
  burnTime: number;
  thrustCurve?: ThrustCurvePoint[];
}
export type Part = FinSet | InnerTube | LaunchLug | Parachute | MassItem | Motor;
export type Component = Section | Part;
export type Kind = Component["kind"];

export interface VehicleDesign {
  schema: 1;
  name: string;
  sections: Section[];
  /** Uses this Cd in the simulator in place of the build-up estimate. */
  cdOverride?: number;
}
