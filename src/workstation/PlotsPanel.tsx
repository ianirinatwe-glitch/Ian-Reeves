/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useMemo } from "react";
import { LineChart, Series } from "../ui/LineChart";
import { Panel } from "../ui/primitives";
import type { Workstation } from "./useWorkstation";

const C = { s1: "#6cc8ff", s2: "#ffbf47", s3: "#4fe0b6", s4: "#c79bff" };

export function PlotsPanel({ ws }: { ws: Workstation }) {
  const t = ws.sim.telemetry;
  const s = ws.sim.summary;

  const data = useMemo(() => {
    const col = (f: (p: (typeof t)[number]) => number) => t.map(f);
    return {
      time: col((p) => p.time),
      altitude: col((p) => p.altitude),
      velocity: col((p) => p.velocity),
      accelG: col((p) => p.acceleration / 9.80665),
      mach: col((p) => p.mach),
      mass: col((p) => p.mass),
      thrust: col((p) => p.thrust),
      drag: col((p) => p.dragForce),
      downrange: col((p) => p.downrange),
      q: col((p) => 0.5 * p.density * p.velocity * p.velocity / 1000),
    };
  }, [t]);

  const markers = useMemo(() => {
    const m = [{ x: s.apogeeTime, label: "apogee" }];
    if (s.maxDynamicPressureTime !== undefined && s.maxDynamicPressure) m.push({ x: s.maxDynamicPressureTime, label: "max-Q" });
    return m;
  }, [s]);

  const one = (key: string, label: string, color: string, values: number[], unit: string): Series[] => [{ key, label, color, values, unit }];

  return (
    <div className="ow-charts">
      <Panel>
        <LineChart title="Altitude" x={data.time} xLabel="Time" xUnit="s" area markers={markers}
          series={one("alt", "Altitude", C.s1, data.altitude, "m")} />
      </Panel>
      <Panel>
        <LineChart title="Speed" x={data.time} xLabel="Time" xUnit="s" markers={markers}
          series={one("v", "Speed", C.s1, data.velocity, "m/s")} />
      </Panel>
      <Panel>
        <LineChart title="Mach number" x={data.time} xLabel="Time" xUnit="s" markers={markers}
          series={one("m", "Mach", C.s2, data.mach, "")} />
      </Panel>
      <Panel>
        <LineChart title="Acceleration" x={data.time} xLabel="Time" xUnit="s" markers={markers}
          series={one("a", "Acceleration", C.s3, data.accelG, "g")} />
      </Panel>
      <Panel>
        <LineChart title="Thrust and drag" x={data.time} xLabel="Time" xUnit="s" markers={markers}
          series={[
            { key: "th", label: "Thrust", color: C.s2, values: data.thrust, unit: "N" },
            { key: "dr", label: "Drag", color: C.s4, values: data.drag, unit: "N" },
          ]} />
      </Panel>
      <Panel>
        <LineChart title="Dynamic pressure" x={data.time} xLabel="Time" xUnit="s" markers={markers}
          series={one("q", "Dynamic pressure", C.s4, data.q, "kPa")} />
      </Panel>
      <Panel>
        <LineChart title="Vehicle mass" x={data.time} xLabel="Time" xUnit="s"
          series={one("mass", "Mass", C.s3, data.mass, "kg")} />
      </Panel>
      <Panel className="ow-wide" id="flight-path">
        <LineChart title="Flight path (equal scale)" x={data.downrange} xLabel="Downrange" xUnit="m" height={300} equalAspect
          series={one("path", "Altitude", C.s1, data.altitude, "m")} />
      </Panel>
    </div>
  );
}
