/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { Suspense, lazy, useState } from "react";
import { Segmented } from "../ui/primitives";
import type { Workstation } from "./useWorkstation";

/**
 * The aerodynamics lab reuses the existing analysis modules. They are loaded on demand,
 * so the main workstation stays light and a failure in one tool cannot take the app down.
 */
const CFDAnalysis = lazy(() => import("../components/CFDAnalysis"));
const WindTunnel = lazy(() => import("../components/WindTunnel"));
const NoseconeOptimizer = lazy(() => import("../components/NoseconeOptimizer"));
const BlueprintScanner = lazy(() => import("../components/BlueprintScanner"));

type LabTool = "cfd" | "tunnel" | "nose" | "blueprint";

const TOOLS: { id: LabTool; label: string }[] = [
  { id: "cfd", label: "CFD analysis" },
  { id: "tunnel", label: "Wind tunnel" },
  { id: "nose", label: "Nose cone" },
  { id: "blueprint", label: "Blueprint scanner" },
];

export function LabPanel({ ws }: { ws: Workstation }) {
  const [tool, setTool] = useState<LabTool>("cfd");

  return (
    <div className="ow-stack" style={{ gap: 14 }}>
      <Segmented<LabTool> label="Aerodynamics lab tools" value={tool} options={TOOLS} onChange={setTool} />
      <p className="ow-sub" role="note">
        Experimental. {tool === "blueprint"
          ? "The scanner does not yet measure your drawing: detected features, masses and confidence values are illustrative placeholders. Do not use them as data."
          : "These are simplified approximations, not CFD or wind-tunnel data. Use the Rocket designer for mass, stability and drag."}
      </p>
      <ErrorBoundary key={tool}>
        <Suspense fallback={<div className="ow-fallback">Loading tool…</div>}>
          <div className="ow-lab">
            {tool === "cfd" && <CFDAnalysis aeroInputs={ws.aero} onAeroChange={ws.setAero} />}
            {tool === "tunnel" && <WindTunnel aeroInputs={ws.aero} />}
            {tool === "nose" && (
              <NoseconeOptimizer aeroInputs={ws.aero} onApplyShape={(shape: typeof ws.aero.noseconeType) => ws.setAero({ ...ws.aero, noseconeType: shape })} />
            )}
            {tool === "blueprint" && (
              <BlueprintScanner aeroInputs={ws.aero} rocketParams={ws.params} onApplyLoadedModel={(a, p) => ws.applyModel(p, a)} />
            )}
          </div>
        </Suspense>
      </ErrorBoundary>
    </div>
  );
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode; label?: string }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  componentDidCatch(error: Error) {
    console.error("[OMEGA] Panel crashed:", error);
  }
  render() {
    if (this.state.error) {
      return (
        <div className="ow-panel" role="alert">
          <h2 style={{ fontSize: 14, marginBottom: 6 }}>{this.props.label ?? "This tool"} hit an error</h2>
          <p className="ow-sub">The rest of the workstation is unaffected.</p>
          <button type="button" className="ow-btn ow-btn-sm" style={{ marginTop: 10 }} onClick={() => this.setState({ error: null })}>
            Try again
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
