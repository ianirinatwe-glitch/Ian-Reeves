import React, { useEffect, useRef, useState } from "react";
import { layout, outerRadius, profile, totalLength, referenceDiameter } from "../vehicle/geometry";
import type { DesignAnalysis } from "../vehicle/analysis";
import type { VehicleDesign } from "../vehicle/types";

const W = 1000, H = 360, PAD = 50;
const mm = (v: number) => `${(v * 1000).toFixed(1)} mm`;

interface Props { design: VehicleDesign; analysis: DesignAnalysis; selected: string | null; onSelect: (id: string | null) => void }

export default function SideView({ design, analysis, selected, onSelect }: Props) {
  const svg = useRef<SVGSVGElement>(null);
  const [view, setView] = useState({ zoom: 1, dx: 0, dy: 0 });
  const [measuring, setMeasuring] = useState(false);
  const [points, setPoints] = useState<{ x: number; y: number }[]>([]);
  const drag = useRef<{ x: number; y: number; moved: boolean } | null>(null);

  const parts = layout(design);
  const length = Math.max(0.05, totalLength(design));
  const finTop = parts.reduce((m, p) => (p.component.kind === "finset" ? Math.max(m, outerRadius(p.section, p.component.position) + p.component.span) : m), referenceDiameter(design) / 2);
  const scale = Math.min((W - 2 * PAD) / length, (H - 2 * PAD - 40) / Math.max(0.01, 2 * finTop)) * view.zoom;
  const X = (x: number) => PAD + view.dx + x * scale;
  const Y = (r: number) => H / 2 + view.dy - r * scale; // r positive upwards

  const toSvg = (e: { clientX: number; clientY: number }) => {
    const m = svg.current!.getScreenCTM()!.inverse();
    return { x: e.clientX * m.a + e.clientY * m.c + m.e, y: e.clientX * m.b + e.clientY * m.d + m.f };
  };

  // Wheel zoom needs a non-passive listener so the page does not scroll with it.
  useEffect(() => {
    const el = svg.current!;
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      setView((v) => ({ ...v, zoom: Math.min(20, Math.max(0.5, v.zoom * (e.deltaY < 0 ? 1.15 : 1 / 1.15))) }));
    };
    el.addEventListener("wheel", wheel, { passive: false });
    return () => el.removeEventListener("wheel", wheel);
  }, []);

  const outline = (p: (typeof parts)[number]) => {
    const c = p.component;
    const poly = (pts: [number, number][]) => pts.map(([x, r]) => `${X(x).toFixed(2)},${Y(r).toFixed(2)}`).join(" ");
    if (c.kind === "nosecone" || c.kind === "bodytube" || c.kind === "transition") {
      const pts = profile(c, 60);
      return [poly([...pts.map((q) => [p.x + q.x, q.r] as [number, number]), ...[...pts].reverse().map((q) => [p.x + q.x, -q.r] as [number, number])])];
    }
    if (c.kind === "finset") {
      const r = outerRadius(p.section, c.position);
      const fin = (sign: number) => poly([[p.x, sign * r], [p.x + c.sweep, sign * (r + c.span)], [p.x + c.sweep + c.tipChord, sign * (r + c.span)], [p.x + c.rootChord, sign * r]]);
      return [fin(1), fin(-1)];
    }
    const h = c.diameter / 2;
    const centre = c.kind === "launchlug" ? -(outerRadius(p.section, c.position) + h) : 0;
    return [poly([[p.x, centre + h], [p.x + p.length, centre + h], [p.x + p.length, centre - h], [p.x, centre - h]])];
  };

  const marker = (x: number, label: string, cls: string) => (
    <g className={cls}>
      <line x1={X(x)} x2={X(x)} y1={Y(finTop) - 14} y2={Y(0)} />
      <circle cx={X(x)} cy={Y(0)} r={6} />
      <text x={X(x)} y={Y(finTop) - 18} textAnchor="middle">{label} {mm(x)}</text>
    </g>
  );

  const dimY = Y(-finTop) + 28;
  const picked = parts.find((p) => p.component.id === selected);
  const measured = points.length === 2 ? Math.hypot(points[1].x - points[0].x, points[1].y - points[0].y) / scale : null;

  return (
    <div>
      <div className="dz-tools">
        <button type="button" className="ow-btn ow-btn-sm" aria-label="Zoom in" onClick={() => setView((v) => ({ ...v, zoom: Math.min(20, v.zoom * 1.3) }))}>+</button>
        <button type="button" className="ow-btn ow-btn-sm" aria-label="Zoom out" onClick={() => setView((v) => ({ ...v, zoom: Math.max(0.5, v.zoom / 1.3) }))}>−</button>
        <button type="button" className="ow-btn ow-btn-sm" onClick={() => { setView({ zoom: 1, dx: 0, dy: 0 }); setPoints([]); }}>Fit</button>
        <button type="button" className="ow-btn ow-btn-sm" aria-pressed={measuring} onClick={() => { setMeasuring(!measuring); setPoints([]); }}>Measure</button>
        <span className="ow-sub">{measuring ? (measured !== null ? `Distance ${mm(measured)}` : "Click two points") : "Drag to pan, scroll to zoom"}</span>
      </div>
      <svg
        ref={svg}
        className="dz-side"
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label={`Side view of ${design.name}. Length ${mm(length)}.`}
        style={{ cursor: measuring ? "crosshair" : "grab" }}
        onPointerDown={(e) => { drag.current = { ...toSvg(e), moved: false }; }}
        onPointerMove={(e) => {
          const d = drag.current;
          if (!d || measuring) return;
          const p = toSvg(e);
          if (!d.moved && Math.hypot(p.x - d.x, p.y - d.y) < 4) return;
          const dx = p.x - d.x, dy = p.y - d.y;
          drag.current = { x: p.x, y: p.y, moved: true };
          setView((v) => ({ ...v, dx: v.dx + dx, dy: v.dy + dy }));
        }}
        onPointerUp={(e) => {
          const d = drag.current;
          drag.current = null;
          if (!d || d.moved) return;
          if (measuring) {
            const p = toSvg(e);
            setPoints((list) => (list.length === 2 ? [p] : [...list, p]));
          } else onSelect((e.target as Element).getAttribute("data-id"));
        }}
        onPointerLeave={() => { drag.current = null; }}
      >
        <line className="dz-axis" x1={0} x2={W} y1={Y(0)} y2={Y(0)} />
        {parts.map((p) =>
          outline(p).map((pts, i) => (
            <polygon key={p.component.id + i} data-id={p.component.id} points={pts}
              className={`dz-part ${p.parent && p.component.kind !== "finset" && p.component.kind !== "launchlug" ? "inner" : ""} ${p.component.id === selected ? "sel" : ""}`}>
              <title>{p.component.name}</title>
            </polygon>
          )))}
        {design.sections.length > 0 && (
          <g className="dz-dim">
            <line x1={X(0)} x2={X(length)} y1={dimY} y2={dimY} />
            <line x1={X(0)} x2={X(0)} y1={Y(0)} y2={dimY + 6} />
            <line x1={X(length)} x2={X(length)} y1={Y(0)} y2={dimY + 6} />
            <text x={X(length / 2)} y={dimY + 16} textAnchor="middle">{mm(length)} overall · Ø {mm(referenceDiameter(design))}</text>
            {picked && (
              <text x={X(picked.x + picked.length / 2)} y={dimY + 34} textAnchor="middle" className="sel">
                {picked.component.name}: {mm(picked.length)} at x = {mm(picked.x)}
              </text>
            )}
          </g>
        )}
        {analysis.valid && analysis.stability.cnAlpha > 0 && marker(analysis.stability.cp, "CP", "dz-cp")}
        {analysis.valid && analysis.mass.liftoff.mass > 0 && marker(analysis.mass.liftoff.cg, "CG", "dz-cg")}
        {points.map((p, i) => <circle key={i} cx={p.x} cy={p.y} r={4} className="dz-pt" />)}
        {points.length === 2 && <line className="dz-measure" x1={points[0].x} y1={points[0].y} x2={points[1].x} y2={points[1].y} />}
      </svg>
    </div>
  );
}
