/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from "react";
import { NumberField, Panel, Switch, Badge } from "../ui/primitives";
import { PRESETS, PresetKey } from "./presets";
import { PARAM_LIMITS } from "./storage";
import { analyzeMotor, motorClass } from "../simulation/motor";
import type { Workstation } from "./useWorkstation";

const SAMPLE_CURVE = `# Sample Class-M thrust curve (time s, thrust N)
time,thrust
0.0,0
0.2,1900
0.5,1700
1.0,1500
2.0,1450
3.0,1300
4.0,1100
4.5,0
`;

export function downloadSampleCurve() {
  const blob = new Blob([SAMPLE_CURVE], { type: "text/csv" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "sample_thrust_curve.csv";
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

type F = (key: keyof typeof PARAM_LIMITS) => { min: number; max: number };
const lim: F = (k) => ({ min: PARAM_LIMITS[k][0], max: PARAM_LIMITS[k][1] });

export function ParameterDeck({ ws }: { ws: Workstation }) {
  const { params, setParam } = ws;
  const motor = analyzeMotor(params, ws.thrustCurve);
  const hasCurve = !!ws.thrustCurve;

  return (
    <>
      <Panel title="Vehicle" hint="Live: results update as you type">
        <div className="ow-stack">
          <div className="ow-seg" role="group" aria-label="Presets" style={{ width: "100%" }}>
            {(Object.keys(PRESETS) as PresetKey[]).map((k) => (
              <button key={k} type="button" aria-pressed={ws.activePreset === k} onClick={() => ws.applyPreset(k)} style={{ flex: 1 }} title={PRESETS[k].name}>
                {PRESETS[k].short}
              </button>
            ))}
          </div>

          <div className="ow-grid2">
            <NumberField label="Dry mass" unit="kg" value={params.dryMass} onChange={(v) => setParam("dryMass", v)} step={0.5} {...lim("dryMass")} />
            <NumberField label="Propellant" unit="kg" value={params.propellantMass} onChange={(v) => setParam("propellantMass", v)} step={0.5} {...lim("propellantMass")} />
            <NumberField label="Diameter" unit="m" value={params.diameter} onChange={(v) => setParam("diameter", v)} step={0.01} {...lim("diameter")} />
            <NumberField label="Drag coeff. Cd" value={params.dragCoefficient} onChange={(v) => setParam("dragCoefficient", v)} step={0.01} {...lim("dragCoefficient")} />
          </div>
        </div>
      </Panel>

      <Panel title="Motor" hint={`Class ${motorClass(motor.totalImpulse)} · Isp ${motor.specificImpulse} s`}>
        <div className="ow-stack">
          <div className="ow-grid2">
            <NumberField label="Thrust" unit="N" value={params.thrust} onChange={(v) => setParam("thrust", v)} step={50} hint={hasCurve ? "peak of curve" : undefined} {...lim("thrust")} />
            <NumberField label="Burn time" unit="s" value={params.burnTime} onChange={(v) => setParam("burnTime", v)} step={0.1} {...lim("burnTime")} />
            <NumberField label="Exhaust velocity" unit="m/s" value={params.exhaustVelocity} onChange={(v) => setParam("exhaustVelocity", v)} step={50} {...lim("exhaustVelocity")} />
          </div>

          <MotorCheck ws={ws} />
          <ThrustCurveCard ws={ws} />
        </div>
      </Panel>

      <Panel title="Launch & environment">
        <div className="ow-stack">
          <div className="ow-grid2">
            <NumberField label="Launch angle" unit="°" value={params.launchAngle} onChange={(v) => setParam("launchAngle", v)} step={1} hint="90 = vertical" {...lim("launchAngle")} />
            <NumberField label="Rail length" unit="m" value={params.railLength} onChange={(v) => setParam("railLength", v)} step={0.5} {...lim("railLength")} />
            <NumberField label="Wind speed" unit="m/s" value={params.windSpeed} onChange={(v) => setParam("windSpeed", v)} step={0.5} {...lim("windSpeed")} />
            <NumberField label="Wind blows toward" unit="°" value={params.windDirection} onChange={(v) => setParam("windDirection", v)} step={15} hint="0 = downrange" {...lim("windDirection")} />
          </div>
          <Switch
            checked={ws.useWaveDrag}
            onChange={ws.setUseWaveDrag}
            label="Transonic drag rise"
            description="Raises Cd around Mach 0.8 to 1.3. Turn off only for sub-Mach 0.8 flights."
          />
        </div>
      </Panel>
    </>
  );
}

/** Shows when thrust, burn time, exhaust velocity and propellant disagree, with one-click fixes. */
function MotorCheck({ ws }: { ws: Workstation }) {
  const m = analyzeMotor(ws.params, ws.thrustCurve);

  if (m.status === "consistent") {
    return (
      <div className="ow-row">
        <Badge tone="ok">Motor consistent</Badge>
        <span className="ow-sub">
          {m.totalImpulse.toLocaleString()} N·s · burns {m.propellantBurned} kg · T/W {m.thrustToWeight}
        </span>
      </div>
    );
  }

  return (
    <div className="ow-finding" data-sev="warning" role="status">
      <span className="ow-dot" />
      <div>
        <h4>{m.status === "unburned" ? "Some propellant never burns" : "Propellant runs out early"}</h4>
        <p>
          {m.status === "unburned"
            ? `Thrust × burn time uses ${m.propellantBurned} kg, leaving ${m.propellantUnburned} kg as dead weight.`
            : `At ${m.massFlow} kg/s the tank is empty after ${m.depletionTime} s, before the ${ws.params.burnTime} s burn time.`}
        </p>
        {m.fixes.length > 0 && (
          <div className="ow-row" style={{ marginTop: 8 }}>
            {m.fixes.map((f) => (
              <button key={f.label} type="button" className="ow-btn ow-btn-sm" onClick={() => ws.patchParams(f.patch)}>
                {f.label}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function ThrustCurveCard({ ws }: { ws: Workstation }) {
  const [over, setOver] = useState(false);

  const readFile = (file: File | undefined) => {
    if (!file) return;
    if (file.size > 2_000_000) return;
    const reader = new FileReader();
    reader.onload = () => ws.loadThrustCurveText(String(reader.result ?? ""), file.name);
    reader.readAsText(file);
  };

  if (ws.thrustCurve) {
    const curve = ws.thrustCurve;
    return (
      <div className="ow-finding" data-sev="info">
        <span className="ow-dot" />
        <div style={{ minWidth: 0 }}>
          <h4 style={{ overflow: "hidden", textOverflow: "ellipsis" }}>Thrust curve: {ws.thrustCurveName}</h4>
          <p>
            {curve.length} points over {curve[curve.length - 1].time} s. Replaces constant thrust.
          </p>
          <div className="ow-row" style={{ marginTop: 8 }}>
            <button type="button" className="ow-btn ow-btn-sm" onClick={ws.clearThrustCurve}>
              Remove curve
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="ow-stack" style={{ gap: 8 }}>
      <div className="ow-drop" data-over={over} onDragEnter={() => setOver(true)} onDragLeave={() => setOver(false)} onDrop={() => setOver(false)}>
        <input type="file" accept=".csv,.txt,text/csv,text/plain" aria-label="Upload thrust curve CSV" onChange={(e) => { readFile(e.target.files?.[0]); e.target.value = ""; }} />
        Drop a thrust curve CSV here, or click to browse
        <div style={{ fontSize: 11, color: "var(--text-faint)", marginTop: 4 }}>Two columns: time (s), thrust (N)</div>
      </div>
      <button type="button" className="ow-btn ow-btn-sm ow-btn-ghost" onClick={downloadSampleCurve} style={{ justifySelf: "start" }}>
        Download sample CSV
      </button>
    </div>
  );
}
