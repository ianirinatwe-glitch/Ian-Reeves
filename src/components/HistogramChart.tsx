/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from "react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from "recharts";
import { MonteCarloResult } from "../simulation/types";

interface HistogramChartProps {
  result: MonteCarloResult;
}

export const HistogramChart: React.FC<HistogramChartProps> = ({ result }) => {
  const chartData = result.histogram;

  const CustomTooltip = ({ active, payload }: any) => {
    if (active && payload && payload.length) {
      const data = payload[0].payload;
      return (
        <div className="bg-[#161B22]/95 border border-border-dim p-2.5 rounded shadow-xl font-mono text-xs text-text-dim">
          <p className="text-accent-warning font-bold mb-1 uppercase">Apogee Limits:</p>
          <p className="text-text-bright font-black">{data.binMin}m — {data.binMax}m</p>
          <div className="mt-1.5 flex justify-between space-x-4 border-t border-border-dim pt-1 text-[11px]">
            <span className="text-text-dim/80">Occurrences:</span>
            <span className="font-bold text-accent-warning">{data.count} flights</span>
          </div>
          <p className="text-[10px] text-text-dim/60 mt-0.5">
            ({((data.count / result.runs.length) * 100).toFixed(1)}% of fleet sample)
          </p>
        </div>
      );
    }
    return null;
  };

  return (
    <div className="bg-panel border border-border-dim rounded-lg p-5 relative" id="monte-carlo-distribution-charts">
      <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-accent-warning flex items-center mb-4">
        <span className="inline-block w-2.5 h-2.5 rounded-sm bg-accent-warning mr-2 animate-pulse" />
        Apogee Dispersion Frequency Histogram
      </h3>

      <div className="h-[250px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={chartData} margin={{ top: 5, right: 10, left: -20, bottom: 5 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#30363D" />
            <XAxis dataKey="binLabel" stroke="#8B949E" tick={{ fontSize: 9 }} />
            <YAxis stroke="#8B949E" tick={{ fontSize: 10 }} allowDecimals={false} />
            <Tooltip content={<CustomTooltip />} />
            <Bar
              name="Fitted Runs Count"
              dataKey="count"
              fill="#D29922"
              stroke="#F0F6FC"
              strokeWidth={0.5}
              radius={[2, 2, 0, 0]}
              maxBarSize={50}
            />
          </BarChart>
        </ResponsiveContainer>
      </div>

      <div className="mt-4 flex flex-wrap gap-4 text-[10px] font-mono border-t border-border-dim/60 pt-2 text-text-dim">
        <div className="flex items-center">
          <span className="w-2.5 h-2.5 bg-accent-warning mr-1.5 rounded-sm border border-border-dim" />
          <span>Fitted Counts</span>
        </div>
        <p className="text-text-dim/80">
          Gaussian pertubations analyze structural tolerances & trajectory drift risks over N = {result.runs.length} conditions.
        </p>
      </div>
    </div>
  );
};
