/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from "react";
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  Brush,
} from "recharts";
import { TelemetryPoint } from "../simulation/types";

interface TrajectoryChartsProps {
  telemetry: TelemetryPoint[];
}

type ChartType = "altitude" | "velocity" | "acceleration" | "flight2d" | "massThrust" | "mach";

export const TrajectoryCharts: React.FC<TrajectoryChartsProps> = ({ telemetry }) => {
  const [activeChart, setActiveChart] = useState<ChartType>("altitude");

  if (!telemetry || telemetry.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center h-80 border-2 border-dashed border-slate-800 rounded-lg p-6 bg-slate-900/20 text-slate-500 font-mono text-center">
        <span className="mb-2">Awaiting Simulation Engine Launch...</span>
        <span className="text-xs text-slate-600">Enter parameters and run simulation to plot trajectory telemetry.</span>
      </div>
    );
  }

  // To prevent rendering performance lag with huge datasets, we downsample if telemetry points are massive
  // Since time step of 0.05 can generate up to 24000 points, we downsample to about 200 points for graphing.
  const downsampleDataset = (data: TelemetryPoint[], maxPoints = 300) => {
    if (data.length <= maxPoints) return data;
    const step = Math.ceil(data.length / maxPoints);
    const sampled = [];
    for (let i = 0; i < data.length; i += step) {
      sampled.push(data[i]);
    }
    // Always include the absolute last telemetry point (touchdown)
    const last = data[data.length - 1];
    if (sampled[sampled.length - 1].time !== last.time) {
      sampled.push(last);
    }
    return sampled;
  };

  const chartData = downsampleDataset(telemetry);

  const CustomTooltip = ({ active, payload, label }: any) => {
    if (active && payload && payload.length) {
      return (
        <div className="bg-[#161B22]/95 border border-border-dim p-3 rounded shadow-xl font-mono text-xs text-text-dim">
          <p className="text-accent-blue font-bold mb-1.5">TIME: {label} s</p>
          {payload.map((item: any) => (
            <p key={item.name} className="flex justify-between space-x-4">
              <span className="text-[#8B949E]">{item.name}:</span>
              <span className="font-semibold text-[#F0F6FC]">
                {typeof item.value === "number" ? item.value.toLocaleString(undefined, { minimumFractionDigits: 1, maximumFractionDigits: 2 }) : item.value}
                {item.unit}
              </span>
            </p>
          ))}
        </div>
      );
    }
    return null;
  };

  return (
    <div className="bg-panel border border-border-dim rounded-lg p-5 relative" id="flight-data-graphs-panel">
      {/* Tabs */}
      <div className="flex flex-wrap items-center justify-between border-b border-border-dim pb-3 mb-4 gap-2">
        <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-text-dim flex items-center">
          <span className="inline-block w-2.5 h-2.5 rounded-sm bg-accent-blue animate-pulse mr-2" />
          Flight Trajectory Telemetry plots
        </h3>
        <div className="flex flex-wrap gap-1 bg-[#0D1117] p-1 rounded border border-border-dim">
          {(
            [
              { id: "altitude", label: "Altitude" },
              { id: "velocity", label: "Velocity" },
              { id: "acceleration", label: "Acceleration (G)" },
              { id: "flight2d", label: "2D Flight Profile" },
              { id: "massThrust", label: "Propulsion/Mass" },
              { id: "mach", label: "Mach Level" },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveChart(tab.id)}
              className={`text-[10px] font-mono font-bold px-2.5 py-1 rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeChart === tab.id
                  ? "bg-accent-blue text-[#0B0E14] font-black"
                  : "text-text-dim hover:text-text-bright"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      <div key={activeChart} className="h-[350px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          {activeChart === "altitude" ? (
            <LineChart data={chartData} margin={{ top: 10, right: 30, left: 10, bottom: 5 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#30363D" />
              <XAxis dataKey="time" stroke="#8B949E" label={{ value: "Time (s)", position: "insideBottomRight", offset: -5, fill: "#8B949E", fontSize: 10 }} tick={{ fontSize: 9 }} />
              <YAxis stroke="#8B949E" label={{ value: "Altitude (m)", angle: -90, position: "insideLeft", fill: "#8B949E", fontSize: 10 }} tick={{ fontSize: 9 }} />
              <Tooltip content={<CustomTooltip />} />
              <Legend wrapperStyle={{ fontSize: 10, fontFamily: "monospace", color: "#8B949E" }} />
              <Line name="Altitude" type="monotone" dataKey="altitude" stroke="#58A6FF" strokeWidth={2.5} dot={false} unit=" m" activeDot={{ r: 5 }} />
              <Brush dataKey="time" height={25} stroke="#30363D" fill="#0B0E14" />
            </LineChart>
          ) : activeChart === "velocity" ? (
            <LineChart data={chartData} margin={{ top: 10, right: 30, left: 10, bottom: 5 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#30363D" />
              <XAxis dataKey="time" stroke="#8B949E" label={{ value: "Time (s)", position: "insideBottomRight", offset: -5, fill: "#8B949E", fontSize: 10 }} tick={{ fontSize: 9 }} />
              <YAxis stroke="#8B949E" label={{ value: "Velocity (m/s)", angle: -90, position: "insideLeft", fill: "#8B949E", fontSize: 10 }} tick={{ fontSize: 9 }} />
              <Tooltip content={<CustomTooltip />} />
              <Legend wrapperStyle={{ fontSize: 10, fontFamily: "monospace", color: "#8B949E" }} />
              <Line name="Total Velocity" type="monotone" dataKey="velocity" stroke="#3FB950" strokeWidth={2} dot={false} unit=" m/s" />
              <Line name="Vertical (Vy)" type="monotone" dataKey="velocityY" stroke="#58A6FF" strokeDasharray="5 5" strokeWidth={1.5} dot={false} unit=" m/s" />
              <Line name="Horizontal (Vx)" type="monotone" dataKey="velocityX" stroke="#D29922" strokeDasharray="3 3" strokeWidth={1.5} dot={false} unit=" m/s" />
              <Brush dataKey="time" height={25} stroke="#30363D" fill="#0B0E14" />
            </LineChart>
          ) : activeChart === "acceleration" ? (
            <LineChart data={chartData} margin={{ top: 10, right: 30, left: 10, bottom: 5 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#30363D" />
              <XAxis dataKey="time" stroke="#8B949E" label={{ value: "Time (s)", position: "insideBottomRight", offset: -5, fill: "#8B949E", fontSize: 10 }} tick={{ fontSize: 9 }} />
              <YAxis stroke="#8B949E" label={{ value: "Acceleration (m/s²)", angle: -90, position: "insideLeft", fill: "#8B949E", fontSize: 10 }} tick={{ fontSize: 9 }} />
              <Tooltip content={<CustomTooltip />} />
              <Legend wrapperStyle={{ fontSize: 10, fontFamily: "monospace", color: "#8B949E" }} />
              <Line name="Net G-Force Acceleration" type="monotone" dataKey="acceleration" stroke="#F85149" strokeWidth={2.5} dot={false} unit=" m/s²" />
              <Line name="Vertical (Ay)" type="monotone" dataKey="accelerationY" stroke="#F85149" strokeDasharray="5 5" strokeWidth={1.5} dot={false} unit=" m/s²" opacity={0.6} />
              <Line name="Horizontal (Ax)" type="monotone" dataKey="accelerationX" stroke="#3FB950" strokeDasharray="3 3" strokeWidth={1.5} dot={false} unit=" m/s²" />
              <Brush dataKey="time" height={25} stroke="#30363D" fill="#0B0E14" />
            </LineChart>
          ) : activeChart === "flight2d" ? (
            <LineChart data={chartData} margin={{ top: 10, right: 30, left: 20, bottom: 5 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#30363D" />
              <XAxis dataKey="downrange" type="number" domain={["dataMin", "dataMax"]} stroke="#8B949E" label={{ value: "Horizontal Downrange (m)", position: "insideBottomRight", offset: -5, fill: "#8B949E", fontSize: 10 }} tick={{ fontSize: 9 }} />
              <YAxis stroke="#8B949E" label={{ value: "Altitude (m)", angle: -90, position: "insideLeft", fill: "#8B949E", fontSize: 10 }} tick={{ fontSize: 9 }} />
              <Tooltip content={<CustomTooltip />} />
              <Legend wrapperStyle={{ fontSize: 10, fontFamily: "monospace", color: "#8B949E" }} />
              <Line name="Ballistic Path Profile" type="monotone" dataKey="altitude" stroke="#58A6FF" strokeWidth={3} dot={false} unit=" m" />
              <Brush dataKey="downrange" height={25} stroke="#30363D" fill="#0B0E14" />
            </LineChart>
          ) : activeChart === "massThrust" ? (
            <LineChart data={chartData} margin={{ top: 10, right: 30, left: 10, bottom: 5 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#30363D" />
              <XAxis dataKey="time" stroke="#8B949E" label={{ value: "Time (s)", position: "insideBottomRight", offset: -5, fill: "#8B949E", fontSize: 10 }} tick={{ fontSize: 9 }} />
              <YAxis stroke="#8B949E" label={{ value: "Mass (kg) / Thrust (N)", angle: -90, position: "insideLeft", fill: "#8B949E", fontSize: 10 }} tick={{ fontSize: 9 }} />
              <Tooltip content={<CustomTooltip />} />
              <Legend wrapperStyle={{ fontSize: 10, fontFamily: "monospace", color: "#8B949E" }} />
              <Line name="Thrust Force Apply" type="monotone" dataKey="thrust" stroke="#D29922" strokeWidth={2} dot={false} unit=" N" />
              <Line name="Rocket Combined Mass" type="monotone" dataKey="mass" stroke="#F0F6FC" strokeWidth={1.5} dot={false} unit=" kg" />
              <Brush dataKey="time" height={25} stroke="#30363D" fill="#0B0E14" />
            </LineChart>
          ) : (
            <LineChart data={chartData} margin={{ top: 10, right: 30, left: 10, bottom: 5 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#30363D" />
              <XAxis dataKey="time" stroke="#8B949E" label={{ value: "Time (s)", position: "insideBottomRight", offset: -5, fill: "#8B949E", fontSize: 10 }} tick={{ fontSize: 9 }} />
              <YAxis stroke="#8B949E" label={{ value: "Mach Number", angle: -90, position: "insideLeft", fill: "#8B949E", fontSize: 10 }} tick={{ fontSize: 9 }} />
              <Tooltip content={<CustomTooltip />} />
              <Legend wrapperStyle={{ fontSize: 10, fontFamily: "monospace", color: "#8B949E" }} />
              <Line name="Mach Speed Ratio" type="monotone" dataKey="mach" stroke="#D29922" strokeWidth={2.5} dot={false} unit=" Mach" />
              <Brush dataKey="time" height={25} stroke="#30363D" fill="#0B0E14" />
            </LineChart>
          )}
        </ResponsiveContainer>
      </div>
    </div>
  );
};
