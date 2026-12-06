/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useMemo } from "react";
import { Badge, Panel, Stat } from "../ui/primitives";
import { assessFlight, flightEvents } from "./analysis";
import { analyzeMotor } from "../simulation/motor";
import type { Workstation } from "./useWorkstation";

const n0 = (v: number) => Math.round(v).toLocaleString("en-US");
const n1 = (v: number) => (Math.round(v * 10) / 10).toLocaleString("en-US");

export function Overview({ ws }: { ws: Workstation }) {
  const { sim, params } = ws;
  const s = sim.summary;

  const findings = useMemo(
    () => assessFlight(s, params, { useWaveDrag: ws.useWaveDrag, thrustCurve: ws.thrustCurve }),
    [s, params, ws.useWaveDrag, ws.thrustCurve]
  );
  const burnEnd = analyzeMotor(params, ws.thrustCurve).effectiveBurnTime;
  const events = useMemo(() => flightEvents(s, burnEnd), [s, burnEnd]);

  const worst = findings[0]?.severity;
  const verdict =
    worst === "critical" ? <Badge tone="bad">Needs attention</Badge> :
    worst === "warning" ? <Badge tone="warn">Check warnings</Badge> :
    <Badge tone="ok">Nominal flight</Badge>;

  return (
    <div className="ow-stack" style={{ gap: 16 }}>
      <div className="ow-stats" aria-label="Flight summary">
        <Stat hero label="Apogee" value={n0(s.maxAltitude)} unit="m" note={`at T+${n1(s.apogeeTime)} s`} />
        <Stat label="Peak speed" value={n0(s.maxVelocity)} unit="m/s" note={`Mach ${s.maxMach.toFixed(2)}`} />
        <Stat label="Max acceleration" value={n1(s.maxAcceleration / 9.80665)} unit="g" note={`${n0(s.maxAcceleration)} m/s²`} />
        <Stat label="Flight time" value={n1(s.flightDuration)} unit="s" note={s.hasImpacted ? "to ground impact" : "time limit reached"} />
        <Stat label="Downrange" value={n0(s.range)} unit="m" note={s.impactVelocity !== undefined ? `impact ${n0(s.impactVelocity)} m/s` : undefined} />
        <Stat label="Thrust / weight" value={(s.thrustToWeight ?? 0).toFixed(1)} note={s.railExitVelocity !== undefined ? `rail exit ${n1(s.railExitVelocity)} m/s` : "no liftoff"} />
      </div>

      <Panel title="Flight timeline" hint={verdict}>
        <div className="ow-timeline" role="list">
          {events.map((e) => (
            <div className="ow-tl-item" role="listitem" key={e.id}>
              <h4>{e.label}</h4>
              <div>T+{n1(e.time)} s</div>
              {e.altitude !== undefined && e.altitude > 0 && <div>{n0(e.altitude)} m</div>}
              {e.detail && <div>{e.detail}</div>}
            </div>
          ))}
        </div>
      </Panel>

      <Panel title="Engineering review" hint={`${findings.length} note${findings.length === 1 ? "" : "s"}`}>
        {findings.length === 0 ? (
          <p className="ow-sub">No issues found. Rail exit speed, thrust-to-weight and the motor model all look healthy.</p>
        ) : (
          <ul className="ow-findings">
            {findings.map((f) => (
              <li className="ow-finding" data-sev={f.severity} key={f.id}>
                <span className="ow-dot" />
                <div>
                  <h4>{f.title}</h4>
                  <p>{f.detail}</p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}
