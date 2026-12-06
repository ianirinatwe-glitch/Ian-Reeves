/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from "react";
import type { HistogramBin } from "../simulation/types";
import { formatTick, niceTicks } from "./chartUtils";
import { useChartWidth } from "./useChartWidth";

interface Props {
  bins: HistogramBin[];
  mean?: number;
  interval?: [number, number];
  unit?: string;
  height?: number;
}

const M = { top: 18, right: 12, bottom: 38, left: 40 };

/** Accessible SVG histogram with optional mean line and 95% interval band. */
export function Histogram({ bins, mean, interval, unit = "m", height = 240 }: Props) {
  const [active, setActive] = useState<number | null>(null);
  const [box, width] = useChartWidth();
  if (!bins.length) return <div className="ow-empty">No distribution yet.</div>;

  const lo = bins[0].binMin;
  const hi = bins[bins.length - 1].binMax;
  const span = hi - lo || 1;
  const maxCount = Math.max(...bins.map((b) => b.count), 1);
  const yt = niceTicks(0, maxCount, 4);
  const plotW = width - M.left - M.right;
  const plotH = height - M.top - M.bottom;
  const sx = (v: number) => M.left + ((v - lo) / span) * plotW;
  const sy = (v: number) => M.top + plotH - (v / yt.max) * plotH;
  const gap = 2;

  return (
    <figure style={{ margin: 0 }}>
      <div ref={box}>
      <svg
        className="ow-chart"
        width={width}
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label={`Apogee distribution histogram with ${bins.length} bins. Mean ${mean !== undefined ? formatTick(mean) : "n/a"} ${unit}.`}
      >
        {yt.ticks.map((t) => (
          <g key={t}>
            <line className="grid" x1={M.left} x2={width - M.right} y1={sy(t)} y2={sy(t)} />
            <text x={M.left - 6} y={sy(t) + 4} textAnchor="end">
              {t}
            </text>
          </g>
        ))}

        {interval && (
          <rect x={sx(Math.max(lo, interval[0]))} y={M.top} width={Math.max(0, sx(Math.min(hi, interval[1])) - sx(Math.max(lo, interval[0])))} height={plotH} fill="rgba(108,200,255,.07)" />
        )}

        {bins.map((b, i) => {
          const x0 = sx(b.binMin) + gap / 2;
          const w = Math.max(1, sx(b.binMax) - sx(b.binMin) - gap);
          const y = sy(b.count);
          return (
            <g key={i} onMouseEnter={() => setActive(i)} onMouseLeave={() => setActive(null)}>
              <rect x={x0} y={y} width={w} height={M.top + plotH - y} rx={3} fill={active === i ? "#8bd5ff" : "#6cc8ff"} opacity={active === null || active === i ? 0.95 : 0.55} />
              {b.count > 0 && w > 18 && (
                <text x={x0 + w / 2} y={y - 4} textAnchor="middle" style={{ fontSize: 10 }}>
                  {b.count}
                </text>
              )}
              <rect x={x0} y={M.top} width={w} height={plotH} fill="transparent">
                <title>{`${b.binLabel}: ${b.count} runs`}</title>
              </rect>
            </g>
          );
        })}

        {mean !== undefined && mean >= lo && mean <= hi && (
          <g>
            <line x1={sx(mean)} x2={sx(mean)} y1={M.top} y2={M.top + plotH} stroke="#ffbf47" strokeWidth={2} strokeDasharray="5 4" />
            <text x={sx(mean) + (sx(mean) > M.left + plotW * 0.7 ? -5 : 5)} y={M.top - 2} textAnchor={sx(mean) > M.left + plotW * 0.7 ? "end" : "start"} style={{ fill: "#ffbf47", fontSize: 10 }}>
              mean {formatTick(mean)}
            </text>
          </g>
        )}

        <line className="axis" x1={M.left} x2={width - M.right} y1={M.top + plotH} y2={M.top + plotH} />
        {niceTicks(lo, hi, 5).ticks
          .filter((t) => t >= lo && t <= hi)
          .map((t) => (
            <text key={t} x={sx(t)} y={height - M.bottom + 16} textAnchor="middle">
              {formatTick(t)}
            </text>
          ))}
        <text x={M.left + plotW / 2} y={height - 4} textAnchor="middle">
          Apogee altitude ({unit})
        </text>
      </svg>
      </div>
      <div className="ow-readout">
        {active !== null ? (
          <span>
            <b>{bins[active].binLabel}</b> · {bins[active].count} runs ({Math.round((bins[active].count / bins.reduce((s, b) => s + b.count, 0)) * 100)}%)
          </span>
        ) : (
          <span style={{ color: "var(--text-faint)" }}>Shaded band: central 95% of outcomes. Dashed line: mean.</span>
        )}
      </div>
    </figure>
  );
}
