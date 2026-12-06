/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useMemo, useState } from "react";
import { Panel } from "../ui/primitives";
import { downloadBlob, generateSummaryJSON, generateTrajectoryCSV } from "../simulation/reporting";
import type { Workstation } from "./useWorkstation";

const COLS = [
  { key: "time", label: "T (s)", digits: 2 },
  { key: "altitude", label: "Alt (m)", digits: 1 },
  { key: "downrange", label: "Range (m)", digits: 1 },
  { key: "velocity", label: "Speed (m/s)", digits: 1 },
  { key: "mach", label: "Mach", digits: 3 },
  { key: "acceleration", label: "Accel (m/s²)", digits: 1 },
  { key: "mass", label: "Mass (kg)", digits: 2 },
  { key: "thrust", label: "Thrust (N)", digits: 0 },
  { key: "dragForce", label: "Drag (N)", digits: 1 },
] as const;

const PAGE = 100;

/** Telemetry table with paging, plus CSV / JSON / print exports. */
export function DataPanel({ ws }: { ws: Workstation }) {
  const rows = ws.sim.telemetry;
  const [page, setPage] = useState(0);
  const pages = Math.max(1, Math.ceil(rows.length / PAGE));
  const safePage = Math.min(page, pages - 1);
  const slice = useMemo(() => rows.slice(safePage * PAGE, safePage * PAGE + PAGE), [rows, safePage]);

  const stamp = new Date().toISOString().slice(0, 10);

  return (
    <Panel
      title="Telemetry"
      hint={`${rows.length.toLocaleString()} samples`}
      actions={
        <div className="ow-row">
          <button type="button" className="ow-btn ow-btn-sm" onClick={() => downloadBlob(generateTrajectoryCSV(ws.sim), `omega-trajectory-${stamp}.csv`)}>
            CSV
          </button>
          <button type="button" className="ow-btn ow-btn-sm" onClick={() => downloadBlob(generateSummaryJSON(ws.sim, ws.mcResult), `omega-summary-${stamp}.json`, "application/json")}>
            JSON
          </button>
          <button type="button" className="ow-btn ow-btn-sm" onClick={() => window.print()}>
            Print
          </button>
        </div>
      }
    >
      <div className="ow-table-wrap" tabIndex={0} aria-label="Telemetry samples">
        <table className="ow-table">
          <thead>
            <tr>{COLS.map((c) => <th key={c.key} scope="col">{c.label}</th>)}</tr>
          </thead>
          <tbody>
            {slice.map((r, i) => (
              <tr key={safePage * PAGE + i}>
                {COLS.map((c) => <td key={c.key}>{r[c.key].toLocaleString("en-US", { minimumFractionDigits: c.digits, maximumFractionDigits: c.digits })}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="ow-row" style={{ marginTop: 10, justifyContent: "space-between" }}>
        <span className="ow-sub">
          Rows {rows.length ? safePage * PAGE + 1 : 0} to {Math.min(rows.length, safePage * PAGE + PAGE)}
        </span>
        <div className="ow-row">
          <button type="button" className="ow-btn ow-btn-sm" disabled={safePage === 0} onClick={() => setPage(safePage - 1)}>Previous</button>
          <span className="ow-sub">Page {safePage + 1} / {pages}</span>
          <button type="button" className="ow-btn ow-btn-sm" disabled={safePage >= pages - 1} onClick={() => setPage(safePage + 1)}>Next</button>
        </div>
      </div>
    </Panel>
  );
}
