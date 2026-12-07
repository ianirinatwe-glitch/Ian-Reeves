/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useId, useMemo, useRef, useState } from "react";
import { decimate, formatTick, linePath, linear, nearestIndex, niceTicks } from "./chartUtils";
import { useChartWidth } from "./useChartWidth";

export interface Series {
  key: string;
  label: string;
  color: string;
  unit?: string;
  values: number[];
}

export interface Marker {
  x: number;
  label: string;
}

interface Props {
  title: string;
  x: number[];
  xLabel: string;
  xUnit?: string;
  series: Series[];
  yUnit?: string;
  height?: number;
  markers?: Marker[];
  /** Fill the area under the first series. */
  area?: boolean;
  /** Equal x and y scale (for a flight path). */
  equalAspect?: boolean;
}

const M = { top: 12, right: 14, bottom: 34, left: 56 };
const MAX_POINTS = 700;

/**
 * Dependency-free SVG line chart with nice axes, hover/touch/keyboard readout and
 * an accessible text summary.
 */
export function LineChart({ title, x, xLabel, xUnit, series, height = 260, markers, area, equalAspect }: Props) {
  const uid = useId();
  const wrap = useRef<SVGSVGElement>(null);
  const [hover, setHover] = useState<number | null>(null);
  const [box, width] = useChartWidth();

  const model = useMemo(() => {
    const idx = decimate(
      Array.from({ length: x.length }, (_, i) => i),
      MAX_POINTS
    );
    const xs = idx.map((i) => x[i]);
    const all = series.flatMap((s) => idx.map((i) => s.values[i])).filter(Number.isFinite);
    const yMin = all.length ? Math.min(...all) : 0;
    const yMax = all.length ? Math.max(...all) : 1;
    const xt = niceTicks(Math.min(...xs), Math.max(...xs), 6);
    let yt = niceTicks(Math.min(0, yMin), yMax, 5);

    const plotW = width - M.left - M.right;
    const plotH = height - M.top - M.bottom;
    let xDomain: [number, number] = [xt.min, xt.max];
    let yDomain: [number, number] = [yt.min, yt.max];

    if (equalAspect) {
      // Same meters per pixel on both axes.
      const scale = Math.max((xDomain[1] - xDomain[0]) / plotW, (yDomain[1] - yDomain[0]) / plotH);
      xDomain = [xDomain[0], xDomain[0] + scale * plotW];
      yDomain = [yDomain[0], yDomain[0] + scale * plotH];
      yt = niceTicks(yDomain[0], yDomain[1], 5);
    }

    const sx = linear(xDomain, [M.left, M.left + plotW]);
    const sy = linear(yDomain, [M.top + plotH, M.top]);
    const paths = series.map((s) => linePath(idx.map((i) => [sx(x[i]), sy(s.values[i])] as const)));
    return { idx, xt, yt, sx, sy, paths, xDomain, yDomain, plotH, plotW };
  }, [x, series, height, equalAspect, width]);

  const summary = useMemo(() => {
    if (!x.length) return `${title}: no data.`;
    return `${title}. ` + series
      .map((s) => {
        const max = Math.max(...s.values);
        return `${s.label} peaks at ${formatTick(max)}${s.unit ? " " + s.unit : ""}`;
      })
      .join("; ") + ".";
  }, [title, x, series]);

  if (!x.length) {
    return <div className="ow-empty">Run the simulation to see {title.toLowerCase()}.</div>;
  }

  const pick = (clientX: number) => {
    const svg = wrap.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    const vx = ((clientX - rect.left) / rect.width) * width;
    const xv = model.xDomain[0] + ((vx - M.left) / model.plotW) * (model.xDomain[1] - model.xDomain[0]);
    setHover(nearestIndex(x, xv));
  };

  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") return setHover(null);
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    e.preventDefault();
    const step = Math.max(1, Math.round(x.length / 80));
    const cur = hover ?? 0;
    setHover(Math.min(x.length - 1, Math.max(0, cur + (e.key === "ArrowRight" ? step : -step))));
  };

  const hx = hover !== null ? model.sx(x[hover]) : null;
  const clipId = `${uid}-clip`;

  return (
    <figure style={{ margin: 0 }}>
      <div ref={box}>
      <figcaption className="ow-legend">
        <strong style={{ color: "var(--text)", fontWeight: 600 }}>{title}</strong>
        {series.map((s) => (
          <span key={s.key}>
            <i style={{ background: s.color }} />
            {s.label}
            {s.unit ? ` (${s.unit})` : ""}
          </span>
        ))}
      </figcaption>

      <svg
        ref={wrap}
        className="ow-chart"
        width={width}
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label={summary}
        tabIndex={0}
        onMouseMove={(e) => pick(e.clientX)}
        onMouseLeave={() => setHover(null)}
        onTouchStart={(e) => pick(e.touches[0].clientX)}
        onTouchMove={(e) => pick(e.touches[0].clientX)}
        onKeyDown={onKey}
      >
        <defs>
          <clipPath id={clipId}>
            <rect x={M.left} y={M.top} width={model.plotW} height={model.plotH} />
          </clipPath>
          <linearGradient id={`${uid}-fill`} x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor={series[0]?.color} stopOpacity="0.28" />
            <stop offset="100%" stopColor={series[0]?.color} stopOpacity="0" />
          </linearGradient>
        </defs>

        {model.yt.ticks.map((t) => (
          <g key={`y${t}`}>
            <line className="grid" x1={M.left} x2={width - M.right} y1={model.sy(t)} y2={model.sy(t)} />
            <text x={M.left - 8} y={model.sy(t) + 4} textAnchor="end">
              {formatTick(t)}
            </text>
          </g>
        ))}
        {model.xt.ticks.map((t) => (
          <text key={`x${t}`} x={model.sx(t)} y={height - M.bottom + 17} textAnchor="middle">
            {formatTick(t)}
          </text>
        ))}
        <line className="axis" x1={M.left} x2={width - M.right} y1={model.sy(Math.max(0, model.yDomain[0]))} y2={model.sy(Math.max(0, model.yDomain[0]))} />
        <text x={M.left + model.plotW / 2} y={height - 4} textAnchor="middle">
          {xLabel}
          {xUnit ? ` (${xUnit})` : ""}
        </text>

        <g clipPath={`url(#${clipId})`}>
          {area && series[0] && (
            <path
              d={`${model.paths[0]}L${model.sx(x[model.idx[model.idx.length - 1]]).toFixed(2)},${model.sy(0).toFixed(2)}L${model.sx(x[model.idx[0]]).toFixed(2)},${model.sy(0).toFixed(2)}Z`}
              fill={`url(#${uid}-fill)`}
            />
          )}
          {series.map((s, i) => (
            <path key={s.key} d={model.paths[i]} fill="none" stroke={s.color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
          ))}
        </g>

        {markers?.map((m) => {
          const mx = model.sx(m.x);
          if (mx < M.left || mx > width - M.right) return null;
          return (
            <g key={m.label}>
              <line x1={mx} x2={mx} y1={M.top} y2={M.top + model.plotH} stroke="rgba(160,185,230,.35)" strokeDasharray="3 4" />
              <text x={mx + 4} y={M.top + 10} style={{ fontSize: 10 }}>
                {m.label}
              </text>
            </g>
          );
        })}

        {hx !== null && hover !== null && (
          <g pointerEvents="none">
            <line x1={hx} x2={hx} y1={M.top} y2={M.top + model.plotH} stroke="rgba(238,243,251,.5)" />
            {series.map((s) => (
              <circle key={s.key} cx={hx} cy={model.sy(s.values[hover])} r={4} fill={s.color} stroke="#070a10" strokeWidth={2} />
            ))}
          </g>
        )}
      </svg>
      </div>

      <div className="ow-readout" aria-live="off">
        {hover !== null ? (
          <>
            <span>
              {xLabel} <b>{formatTick(x[hover])}</b>
              {xUnit ? ` ${xUnit}` : ""}
            </span>
            {series.map((s) => (
              <span key={s.key} style={{ color: s.color }}>
                {s.label} <b style={{ color: "var(--text)" }}>{formatTick(s.values[hover])}</b>
                {s.unit ? ` ${s.unit}` : ""}
              </span>
            ))}
          </>
        ) : (
          <span style={{ color: "var(--text-faint)" }}>Hover, touch or use the arrow keys to inspect values.</span>
        )}
      </div>
    </figure>
  );
}
