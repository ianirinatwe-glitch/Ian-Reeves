import React, { useState } from "react";
import "./designer.css";
import { Badge, Panel, Switch, NumberField } from "../ui/primitives";
import { addComponent, duplicateComponent, findComponent, KIND_LABEL, moveComponent, parseDesign, removeComponent, starterDesign, updateComponent } from "../vehicle/design";
import type { Component, Kind } from "../vehicle/types";
import type { Notify, Workstation } from "../workstation/useWorkstation";
import SideView from "./SideView";
import View3D from "./View3D";
import PropertyEditor from "./PropertyEditor";
import { exportMesh, type MeshFormat } from "./exportMesh";
import { download, safeName } from "./download";

const g = (v: number) => `${(v * 1000).toFixed(1)} g`;
const mm = (v: number) => `${(v * 1000).toFixed(1)} mm`;
const cal = (v: number) => (Number.isFinite(v) ? `${v.toFixed(2)} cal` : "n/a");

export default function DesignerPanel({ ws, notify }: { ws: Workstation; notify: Notify }) {
  const { design, analysis, setDesign } = ws;
  const [selected, setSelected] = useState<string | null>(null);
  const [view, setView] = useState<"2d" | "3d">("2d");
  const component = selected ? findComponent(design, selected) : undefined;
  const itemMass = (id: string) => analysis.mass.components.find((c) => c.id === id)?.mass ?? 0;

  const add = (kind: Kind) => {
    const r = addComponent(design, kind, selected);
    if ("error" in r) return notify(r.error, "warn");
    setDesign(r.design);
    setSelected(r.id);
  };

  const importFile = async (file: File) => {
    try {
      if (file.size > 1_000_000) throw new Error("too large");
      const parsed = parseDesign(JSON.parse(await file.text()));
      if (!parsed) throw new Error("invalid");
      setDesign(parsed);
      setSelected(null);
      notify(`Opened ${parsed.name}. Undo brings back the previous design.`);
    } catch {
      notify("That is not an OMEGA design file.", "error");
    }
  };

  const tree = (list: Component[], depth: number): React.ReactNode =>
    list.map((c) => (
      <React.Fragment key={c.id}>
        <li>
          <button type="button" className="dz-node" aria-current={c.id === selected ? "true" : undefined} style={{ paddingLeft: 8 + depth * 16 }} onClick={() => setSelected(c.id)}>
            <span>{c.name}</span>
            <small>{g(itemMass(c.id))}</small>
          </button>
        </li>
        {"children" in c && tree(c.children, depth + 1)}
      </React.Fragment>
    ));

  const { mass, stability, drag, margins, issues } = analysis;
  const errors = issues.filter((i) => i.severity === "error");

  return (
    <div className="dz">
      <div className="dz-bar">
        <input className="ow-input dz-name" aria-label="Design name" value={design.name} maxLength={80} onChange={(e) => setDesign({ ...design, name: e.target.value })} />
        <button type="button" className="ow-btn ow-btn-sm" disabled={!ws.canUndo} onClick={ws.undoDesign}>Undo</button>
        <button type="button" className="ow-btn ow-btn-sm" onClick={() => { setDesign(starterDesign()); setSelected(null); }}>Starter design</button>
        <label className="ow-btn ow-btn-sm dz-file">Open
          <input type="file" accept=".json" onChange={(e) => { const f = e.target.files?.[0]; if (f) void importFile(f); e.target.value = ""; }} />
        </label>
        <button type="button" className="ow-btn ow-btn-sm" onClick={() => download(`${safeName(design.name)}.omega.json`, JSON.stringify(design, null, 2), "application/json")}>Save file</button>
        <select className="ow-input ow-select dz-export" aria-label="Export 3D model" value=""
          onChange={(e) => { const f = e.target.value as MeshFormat; exportMesh(design, f).catch(() => notify("Export failed.", "error")); }}>
          <option value="" disabled>Export 3D…</option>
          <option value="stl">STL (mm)</option>
          <option value="obj">OBJ (m)</option>
          <option value="gltf">glTF (m)</option>
        </select>
        <div className="ow-spacer" />
        <Switch checked={ws.linked} onChange={ws.setLinked} label="Drive the flight simulator" />
      </div>

      {ws.linked && !analysis.flight && (
        <div className="ow-finding" data-sev="critical" role="alert"><span className="ow-dot" /><div><h4>Simulator is holding the last valid design</h4><p>Fix the errors listed below, or add a motor, to update it.</p></div></div>
      )}

      <div className="dz-main">
        <Panel title="Assembly">
          <div className="ow-stack">
            <select className="ow-input ow-select" aria-label="Add component" value="" onChange={(e) => add(e.target.value as Kind)}>
              <option value="" disabled>Add component…</option>
              {(Object.keys(KIND_LABEL) as Kind[]).map((k) => <option key={k} value={k}>{KIND_LABEL[k]}</option>)}
            </select>
            <ul className="dz-tree" aria-label="Assembly tree">{tree(design.sections, 0)}</ul>
            {component && (
              <div className="ow-row">
                <button type="button" className="ow-btn ow-btn-sm" onClick={() => setDesign(moveComponent(design, component.id, -1))}>Up</button>
                <button type="button" className="ow-btn ow-btn-sm" onClick={() => setDesign(moveComponent(design, component.id, 1))}>Down</button>
                <button type="button" className="ow-btn ow-btn-sm" disabled={component.kind === "nosecone"} onClick={() => setDesign(duplicateComponent(design, component.id))}>Duplicate</button>
                <button type="button" className="ow-btn ow-btn-sm ow-btn-danger" onClick={() => { setDesign(removeComponent(design, component.id)); setSelected(null); }}>Delete</button>
              </div>
            )}
          </div>
        </Panel>

        <div className="ow-stack dz-centre">
          <Panel>
            <div className="ow-seg" role="group" aria-label="View" style={{ marginBottom: 10 }}>
              <button type="button" aria-pressed={view === "2d"} onClick={() => setView("2d")}>2D side view</button>
              <button type="button" aria-pressed={view === "3d"} onClick={() => setView("3d")}>3D view</button>
            </div>
            {view === "2d"
              ? <SideView design={design} analysis={analysis} selected={selected} onSelect={setSelected} />
              : <View3D design={design} selected={selected} onSelect={setSelected} />}
          </Panel>

          {issues.length > 0 && (
            <ul className="ow-findings" aria-label="Design checks">
              {issues.map((i, n) => (
                <li className="ow-finding" data-sev={i.severity === "error" ? "critical" : "warning"} key={n}>
                  <span className="ow-dot" />
                  <div>{i.id ? <button type="button" className="dz-link" onClick={() => setSelected(i.id!)}>{i.message}</button> : <p>{i.message}</p>}</div>
                </li>
              ))}
            </ul>
          )}

          <Panel title="Analysis" hint={errors.length ? <Badge tone="bad">Fix errors first</Badge> : <Badge tone="warn">Estimates</Badge>}>
            {errors.length === 0 && (
              <div className="dz-cols">
                <dl className="ow-kv">
                  <dt>Liftoff mass</dt><dd>{g(mass.liftoff.mass)}</dd>
                  <dt>Burnout mass</dt><dd>{g(mass.burnout.mass)}</dd>
                  <dt>Propellant</dt><dd>{g(mass.propellant)}</dd>
                  <dt>Payload</dt><dd>{g(mass.payload)}</dd>
                  <dt>Roll inertia</dt><dd>{mass.liftoff.iRoll.toExponential(3)} kg·m²</dd>
                  <dt>Pitch inertia</dt><dd>{mass.liftoff.iPitch.toExponential(3)} kg·m²</dd>
                </dl>
                <dl className="ow-kv">
                  <dt>CG, liftoff / burnout</dt><dd>{mm(mass.liftoff.cg)} / {mm(mass.burnout.cg)}</dd>
                  <dt>CP from nose tip</dt><dd>{mm(stability.cp)}</dd>
                  <dt>Margin at liftoff</dt><dd>{cal(margins.liftoff)}</dd>
                  <dt>Margin at burnout</dt><dd>{cal(margins.burnout)}</dd>
                  <dt>CNα (per rad)</dt><dd>{stability.cnAlpha.toFixed(2)}</dd>
                  <dt>Reference area</dt><dd>{(drag.referenceArea * 1e4).toFixed(2)} cm²</dd>
                </dl>
                <dl className="ow-kv">
                  <dt>Cd at Mach {drag.mach}</dt><dd>{drag.total.toFixed(3)}</dd>
                  <dt>Skin friction</dt><dd>{drag.friction.toFixed(3)}</dd>
                  <dt>Base</dt><dd>{drag.base.toFixed(3)}</dd>
                  <dt>Nose / transition</dt><dd>{drag.pressure.toFixed(3)}</dd>
                  <dt>Fin edges</dt><dd>{drag.fins.toFixed(3)}</dd>
                  <dt>Launch lugs</dt><dd>{drag.lugs.toFixed(3)}</dd>
                </dl>
              </div>
            )}
            <div className="ow-grid2" style={{ marginTop: 12, maxWidth: 320 }}>
              <NumberField label="Cd override" hint="0 = estimate" min={0} max={3} step={0.01} value={design.cdOverride ?? 0}
                onChange={(v) => setDesign({ ...design, cdOverride: v > 0 ? v : undefined })} />
            </div>
            <p className="ow-sub" style={{ marginTop: 10 }}>
              Barrowman stability (subsonic, small angle of attack) and a drag build-up, not CFD or test data. Parachutes add mass only:
              the flight simulator does not yet model recovery. Methods and limits are in docs/ENGINEERING_MODEL.md.
            </p>
          </Panel>
        </div>

        <Panel title="Properties">
          {component
            ? <PropertyEditor component={component} computedMass={itemMass(component.id)} notify={notify}
                patch={(p) => setDesign(updateComponent(design, component.id, p))} />
            : <p className="ow-sub">Select a component in the tree or drawing to edit it.</p>}
        </Panel>
      </div>
    </div>
  );
}
