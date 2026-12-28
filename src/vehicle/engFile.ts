/** RASP .eng motor files (the format used by ThrustCurve.org and most flight simulators). */
import type { ThrustCurvePoint } from "../simulation/types";

export interface EngMotor {
  name: string;
  manufacturer: string;
  diameter: number;       // m
  length: number;         // m
  propellantMass: number; // kg
  totalMass: number;      // kg
  curve: ThrustCurvePoint[];
}

/** Reads the first motor in the file; returns null when the header or data is unusable. */
export function parseEng(text: string): EngMotor | null {
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith(";"));
  const head = lines[0]?.split(/\s+/);
  if (!head || head.length < 7) return null;
  const [name, dia, len, , prop, total] = head;
  const nums = [dia, len, prop, total].map(Number);
  if (!nums.every((n) => Number.isFinite(n) && n > 0) || nums[2] >= nums[3]) return null;
  const curve: ThrustCurvePoint[] = [];
  for (const line of lines.slice(1)) {
    const [time, thrust] = line.split(/\s+/).map(Number);
    if (!Number.isFinite(time) || !Number.isFinite(thrust)) break;
    if (time < 0 || thrust < 0 || (curve.length && time <= curve[curve.length - 1].time)) return null;
    curve.push({ time, thrust });
    if (thrust === 0 && time > 0) break;
  }
  if (curve.length < 2) return null;
  if (curve[0].time > 0) curve.unshift({ time: 0, thrust: 0 }); // the format implies this point
  return { name, manufacturer: head.slice(6).join(" "), diameter: nums[0] / 1000, length: nums[1] / 1000, propellantMass: nums[2], totalMass: nums[3], curve };
}
