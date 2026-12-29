/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { Suspense, lazy, useEffect, useState } from "react";
import { Segmented, Toasts, useToasts } from "./ui/primitives";
import { useWorkstation } from "./workstation/useWorkstation";
import { ParameterDeck } from "./workstation/ParameterDeck";
import { Overview } from "./workstation/Overview";
import { PlotsPanel } from "./workstation/PlotsPanel";
import { DataPanel } from "./workstation/DataPanel";
import { MonteCarloPanel } from "./workstation/MonteCarloPanel";
import { ConfigBar } from "./workstation/ConfigBar";
import { ErrorBoundary } from "./workstation/LabPanel";

// Heavier or optional areas load on demand.
const LabPanel = lazy(() => import("./workstation/LabPanel").then((m) => ({ default: m.LabPanel })));
const AiPanel = lazy(() => import("./workstation/AiPanel").then((m) => ({ default: m.AiPanel })));
const DesignerPanel = lazy(() => import("./designer/DesignerPanel"));
const CloudPanel = lazy(() => import("./workstation/CloudPanel"));

type TabId = "design" | "overview" | "plots" | "data" | "montecarlo" | "lab" | "ai" | "account";

const TABS: { id: TabId; label: string }[] = [
  { id: "design", label: "Rocket designer" },
  { id: "overview", label: "Overview" },
  { id: "plots", label: "Plots" },
  { id: "data", label: "Data" },
  { id: "montecarlo", label: "Monte Carlo" },
  { id: "lab", label: "Aero lab" },
  { id: "ai", label: "AI optimizer" },
  { id: "account", label: "Account" },
];

const isTab = (v: string): v is TabId => TABS.some((t) => t.id === v);

export default function App() {
  const { toasts, notify } = useToasts();
  const ws = useWorkstation(notify);
  const [tab, setTab] = useState<TabId>(() => {
    try {
      const saved = sessionStorage.getItem("omega_tab");
      return saved && isTab(saved) ? saved : "overview";
    } catch {
      return "overview";
    }
  });

  useEffect(() => {
    try {
      sessionStorage.setItem("omega_tab", tab);
    } catch {
      /* storage unavailable: the tab simply is not remembered */
    }
  }, [tab]);

  const s = ws.sim.summary;

  return (
    <div className="ow">
      <header className="ow-top">
        <div className="ow-brand">
          <div className="ow-brand-mark" aria-hidden="true">Ω</div>
          <div>
            <h1>OMEGA Flight Suite</h1>
            <span>Trajectory, propulsion and Monte Carlo analysis</span>
          </div>
        </div>
        <div className="ow-spacer" />
        <ConfigBar ws={ws} />
      </header>

      <div className={`ow-shell${tab === "design" ? " is-wide" : ""}`}>
        {tab !== "design" && (
          <aside className="ow-side" aria-label="Vehicle inputs">
            <ParameterDeck ws={ws} />
          </aside>
        )}

        <main className="ow-main">
          <Segmented<TabId> label="Workstation sections" value={tab} options={TABS} onChange={setTab} />

          <div role="tabpanel" aria-label={TABS.find((t) => t.id === tab)?.label}>
            <ErrorBoundary key={tab} label="This section">
              <Suspense fallback={<div className="ow-fallback">Loading…</div>}>
                {tab === "design" && <DesignerPanel ws={ws} notify={notify} />}
                {tab === "overview" && <Overview ws={ws} />}
                {tab === "plots" && <PlotsPanel ws={ws} />}
                {tab === "data" && <DataPanel ws={ws} />}
                {tab === "montecarlo" && <MonteCarloPanel ws={ws} />}
                {tab === "lab" && <LabPanel ws={ws} />}
                {tab === "ai" && <AiPanel ws={ws} />}
                {tab === "account" && <CloudPanel ws={ws} notify={notify} />}
              </Suspense>
            </ErrorBoundary>
          </div>
        </main>
      </div>

      <p className="ow-sr" aria-live="polite">
        Apogee {Math.round(s.maxAltitude)} meters at {s.apogeeTime} seconds.
      </p>
      <Toasts toasts={toasts} />
    </div>
  );
}
