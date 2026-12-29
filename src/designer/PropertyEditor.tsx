import React from "react";
import { NumberField } from "../ui/primitives";
import { MATERIALS } from "../vehicle/materials";
import { parseEng } from "../vehicle/engFile";
import { parseThrustCurve } from "../simulation/propulsion";
import type { Component } from "../vehicle/types";

type Patch = (patch: Record<string, unknown>) => void;

/** [key, label, unit, factor from SI to display unit] */
const FIELDS: [string, string, string, number][] = [
  ["position", "Position in parent", "mm", 1000],
  ["length", "Length", "mm", 1000],
  ["diameter", "Outer diameter", "mm", 1000],
  ["foreDiameter", "Fore diameter", "mm", 1000],
  ["aftDiameter", "Aft diameter", "mm", 1000],
  ["thickness", "Thickness", "mm", 1000],
  ["count", "Number of fins", "", 1],
  ["rootChord", "Root chord", "mm", 1000],
  ["tipChord", "Tip chord", "mm", 1000],
  ["span", "Span", "mm", 1000],
  ["sweep", "Sweep length", "mm", 1000],
  ["canopyDiameter", "Canopy diameter", "mm", 1000],
  ["mass", "Mass", "g", 1000],
  ["casingMass", "Casing (empty) mass", "g", 1000],
  ["propellantMass", "Propellant mass", "g", 1000],
  ["averageThrust", "Average thrust", "N", 1],
  ["burnTime", "Burn time", "s", 1],
];

const OPTIONS: Record<string, { label: string; values: [string, string][] }> = {
  shape: { label: "Profile", values: [["ogive", "Tangent ogive"], ["conical", "Conical"], ["elliptical", "Elliptical"], ["vonkarman", "Von Kármán"]] },
  crossSection: { label: "Fin cross-section", values: [["square", "Square"], ["rounded", "Rounded"], ["airfoil", "Airfoil"]] },
  category: { label: "Category", values: [["payload", "Payload"], ["avionics", "Avionics"], ["other", "Other"]] },
  material: { label: "Material", values: Object.entries(MATERIALS).map(([id, m]) => [id, `${m.name} (${m.density} kg/m³)`]) },
};

export default function PropertyEditor({ component: c, computedMass, patch, notify }: {
  component: Component;
  computedMass: number;
  patch: Patch;
  notify: (m: string, tone?: "info" | "warn" | "error") => void;
}) {
  const rec = c as unknown as Record<string, unknown>;

  const importMotor = async (file: File) => {
    if (file.size > 200_000) return notify("That file is too large to be a thrust curve.", "error");
    const text = await file.text();
    if (/\.eng$/i.test(file.name)) {
      const m = parseEng(text);
      if (!m) return notify("Could not read that .eng file.", "error");
      patch({
        name: m.name, manufacturer: m.manufacturer, source: "imported", diameter: m.diameter, length: m.length,
        propellantMass: m.propellantMass, casingMass: m.totalMass - m.propellantMass,
        burnTime: m.curve[m.curve.length - 1].time, thrustCurve: m.curve,
      });
      return notify(`Imported ${m.name}. Check it against the manufacturer's data sheet.`);
    }
    const curve = parseThrustCurve(text);
    if (curve.length < 2 || curve[curve.length - 1].time <= 0) return notify("The CSV needs at least two time,thrust rows.", "error");
    patch({ source: "imported", thrustCurve: curve, burnTime: curve[curve.length - 1].time });
    notify("Thrust curve imported. Set the motor's size and masses to match it.");
  };

  return (
    <div className="ow-stack">
      <div className="ow-field">
        <label htmlFor="dz-name">Name</label>
        <input id="dz-name" className="ow-input" value={c.name} maxLength={80} onChange={(e) => patch({ name: e.target.value })} />
      </div>
      {Object.entries(OPTIONS).filter(([k]) => k in rec).map(([key, o]) => (
        <div className="ow-field" key={key}>
          <label htmlFor={`dz-${key}`}>{o.label}</label>
          <select id={`dz-${key}`} className="ow-input ow-select" value={String(rec[key])} onChange={(e) => patch({ [key]: e.target.value })}>
            {o.values.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </div>
      ))}
      <div className="ow-grid2">
        {FIELDS.filter(([k]) => k in rec).map(([key, label, unit, f]) => {
          const hasCurve = c.kind === "motor" && !!c.thrustCurve;
          if (hasCurve && (key === "averageThrust" || key === "burnTime")) return null;
          return (
            <NumberField key={c.id + key} label={label} unit={unit || undefined} min={0}
              step={key === "count" ? 1 : unit === "s" ? 0.1 : 1}
              value={Number(((rec[key] as number) * f).toFixed(3))}
              onChange={(v) => patch({ [key]: key === "count" ? Math.round(v) : v / f })} />
          );
        })}
        <NumberField key={c.id + "override"} label="Mass override" unit="g" min={0} hint="0 = computed"
          value={Number(((c.massOverride ?? 0) * 1000).toFixed(2))}
          onChange={(v) => patch({ massOverride: v > 0 ? v / 1000 : undefined })} />
      </div>
      <p className="ow-sub">Current mass: {(computedMass * 1000).toFixed(1)} g</p>
      {c.kind === "motor" && (
        <>
          <p className="ow-sub">
            {c.source === "imported" ? "Imported data, not verified by OMEGA." : "Your own estimate, not manufacturer data."}
            {c.thrustCurve ? ` Thrust curve with ${c.thrustCurve.length} points.` : " Constant thrust."}
          </p>
          <div className="ow-drop">
            Import a .eng motor file or a time,thrust CSV
            <input type="file" accept=".eng,.csv,.txt" aria-label="Import motor file"
              onChange={(e) => { const f = e.target.files?.[0]; if (f) void importMotor(f); e.target.value = ""; }} />
          </div>
          {c.thrustCurve && <button type="button" className="ow-btn ow-btn-sm" onClick={() => patch({ thrustCurve: undefined, source: "estimate" })}>Remove curve</button>}
        </>
      )}
    </div>
  );
}
