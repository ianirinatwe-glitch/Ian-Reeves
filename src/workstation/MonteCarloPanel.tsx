/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from "react";
import { Histogram } from "../ui/Histogram";
import { Badge, NumberField, Panel, Stat } from "../ui/primitives";
import { downloadBlob, generateMonteCarloCSV } from "../simulation/reporting";
import type { Workstation } from "./useWorkstation";

const n0 = (v: number) => Math.round(v).toLocaleString("en-US");

export function MonteCarloPanel({ ws }: { ws: Workstation }) {
  const { mcConfig, setMcConfig, mcResult: r, mcProgress, mcStale } = ws;
  const running = mcProgress !== null;
  const set = <K extends keyof typeof mcConfig>(k: K, v: number) => setMcConfig({ ...mcConfig, [k]: v });

  return (
    <div className="ow-stack" style={{ gap: 16 }}>
      <Panel title="Dispersion setup" hint="1-sigma uncertainty on each input">
        <div className="ow-grid2" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))" }}>
          <NumberField label="Runs" value={mcConfig.runs} onChange={(v) => set("runs", Math.round(v))} min={10} max={2000} step={10} />
          <NumberField label="Thrust" unit="%" value={mcConfig.thrustVariation} onChange={(v) => set("thrustVariation", v)} min={0} max={30} step={0.5} />
          <NumberField label="Wind speed" unit="m/s" value={mcConfig.windVariation} onChange={(v) => set("windVariation", v)} min={0} max={20} step={0.5} />
          <NumberField label="Launch angle" unit="°" value={mcConfig.launchAngleVariation} onChange={(v) => set("launchAngleVariation", v)} min={0} max={10} step={0.1} />
          <NumberField label="Dry mass" unit="kg" value={mcConfig.massVariation} onChange={(v) => set("massVariation", v)} min={0} max={50} step={0.1} />
        </div>

        <div className="ow-row" style={{ marginTop: 14 }}>
          {!running ? (
            <button type="button" className="ow-btn ow-btn-primary" onClick={() => ws.runMc()}>
              {r ? "Run again" : "Run analysis"}
            </button>
          ) : (
            <button type="button" className="ow-btn" onClick={ws.cancelMc}>Cancel</button>
          )}
          {r?.seed !== undefined && !running && (
            <button type="button" className="ow-btn ow-btn-ghost" onClick={() => ws.runMc(r.seed)} title="Repeat with the same random seed">
              Repeat seed {r.seed}
            </button>
          )}
          {running && (
            <div style={{ flex: 1, minWidth: 160 }} role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round((mcProgress ?? 0) * 100)} aria-label="Monte Carlo progress">
              <div className="ow-progress"><div style={{ width: `${(mcProgress ?? 0) * 100}%` }} /></div>
            </div>
          )}
          {r && !running && mcStale && <Badge tone="warn">Inputs changed since this run</Badge>}
        </div>
      </Panel>

      {!r ? (
        <div className="ow-empty">Run the analysis to see how thrust, wind, angle and mass uncertainty spread the apogee.</div>
      ) : (
        <>
          <div className="ow-stats" style={{ opacity: mcStale ? 0.6 : 1 }}>
            <Stat hero label="Mean apogee" value={n0(r.meanApogee)} unit="m" note={`σ ${n0(r.stdDevApogee)} m`} />
            <Stat label="95% interval" value={`${n0(r.confidenceInterval[0])}–${n0(r.confidenceInterval[1])}`} unit="m" compact />
            {r.apogeePercentiles && <Stat label="Median (P50)" value={n0(r.apogeePercentiles.p50)} unit="m" note={`P5 ${n0(r.apogeePercentiles.p5)} · P95 ${n0(r.apogeePercentiles.p95)}`} />}
            {r.meanRange !== undefined && <Stat label="Mean downrange" value={n0(r.meanRange)} unit="m" note={r.stdDevRange !== undefined ? `σ ${n0(r.stdDevRange)} m` : undefined} />}
          </div>

          <Panel
            title="Apogee distribution"
            hint={`${r.runs.length} flights`}
            actions={
              <button type="button" className="ow-btn ow-btn-sm" onClick={() => downloadBlob(generateMonteCarloCSV(r), `omega-montecarlo-${new Date().toISOString().slice(0, 10)}.csv`)}>
                CSV
              </button>
            }
          >
            <Histogram bins={r.histogram} mean={r.meanApogee} interval={r.confidenceInterval} />
          </Panel>
        </>
      )}
    </div>
  );
}
