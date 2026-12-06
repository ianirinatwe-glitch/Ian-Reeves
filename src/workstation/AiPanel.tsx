/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { Suspense, lazy } from "react";
import { Panel } from "../ui/primitives";
import type { Workstation } from "./useWorkstation";

const AIOptimizer = lazy(() => import("../components/AIOptimizer").then((m) => ({ default: m.AIOptimizer })));

/** Gemini-backed design advice. Sends only numeric parameters and results (never files or account data). */
export function AiPanel({ ws }: { ws: Workstation }) {
  return (
    <div className="ow-stack" style={{ gap: 14 }}>
      <Panel title="What gets sent">
        <p className="ow-sub">
          The current vehicle parameters and the flight summary are sent to the server, which forwards them to Gemini with your priorities.
          Requests are validated and rate limited on the server.
        </p>
      </Panel>
      <Suspense fallback={<div className="ow-fallback">Loading optimizer…</div>}>
        <AIOptimizer params={ws.params} summary={ws.sim.summary} />
      </Suspense>
    </div>
  );
}
