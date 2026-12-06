/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from "react";
import { Cpu, CheckCircle2, AlertTriangle, TrendingDown, ArrowUpRight, BarChart3 } from "lucide-react";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend } from "recharts";
import { AerodynamicInputs, optimizeNosecone } from "../simulation/aerodynamics.ts";
import { SpatialGlassCard } from "./LiquidGlass";

interface NoseconeOptimizerProps {
  aeroInputs: AerodynamicInputs;
  onApplyShape: (shape: "conical" | "ogive" | "karman" | "elliptical") => void;
}

export default function NoseconeOptimizer({ aeroInputs, onApplyShape }: NoseconeOptimizerProps) {
  const optResults = optimizeNosecone(aeroInputs);
  const currentShape = aeroInputs.noseconeType;

  // Build chart dataset for Recharts comparison
  const chartData = optResults.comparisons.map((c) => ({
    name: c.type.toUpperCase(),
    dragCoeff: c.cd,
    dragForceN: c.dragForce,
    apogeeGainM: c.apogeeGain,
    isCurrent: c.type === currentShape,
  }));

  return (
    <div className="space-y-6">
      
      {/* Dynamic Recommendation Header Dashboard */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
        
        {/* Left main recommendation HUD card */}
        <SpatialGlassCard variant="primary" tiltStrength={1.8} className="md:col-span-5 p-5 relative flex flex-col justify-between rounded-2xl">
          <div className="absolute top-0 inset-x-0 h-[2px] bg-gradient-to-r from-transparent via-accent-success/75 to-transparent" />
          <div className="space-y-3">
            <span className="text-[9px] font-mono tracking-widest text-accent-success bg-accent-success/10 px-2 py-0.5 rounded-md border border-accent-success/20 uppercase font-black inline-block">
              Aerodynamic Optimization Advisory
            </span>
            <div className="space-y-1">
              <h3 className="text-sm font-mono font-bold text-text-bright">RECOMMENDED SOLUTION PROFILE:</h3>
              <p className="text-accent-blue font-mono font-black text-xl lg:text-2xl uppercase tracking-tight">
                {optResults.recommendedDesignName}
              </p>
            </div>
          </div>

          <div className="mt-4 p-3 liquid-glass-dark rounded-xl space-y-2.5 font-mono text-xs tabular-nums">
            <div className="flex justify-between">
              <span className="text-text-dim">Current Configuration:</span>
              <span className="text-text-bright font-bold uppercase">{currentShape}</span>
            </div>
            <div className="flex justify-between border-t border-white/5 pt-1.5">
              <span className="text-text-dim">Drag Reduction:</span>
              <span className="text-accent-success font-bold flex items-center">
                <TrendingDown className="w-3.5 h-3.5 mr-0.5" />
                -{optResults.estimatedDragReductionPct}%
              </span>
            </div>
            <div className="flex justify-between border-t border-white/5 pt-1.5">
              <span className="text-text-dim">Apogee Altitude Boost:</span>
              <span className="text-accent-blue font-bold flex items-center">
                <ArrowUpRight className="w-3.5 h-3.5 mr-0.5" />
                +{optResults.estimatedApogeeIncrease} m
              </span>
            </div>
          </div>

          <div className="mt-4 pt-2">
            {currentShape !== optResults.bestType ? (
              <button
                type="button"
                onClick={() => onApplyShape(optResults.bestType)}
                className="w-full py-2.5 bg-accent-success text-bg-deep font-bold font-mono text-xs rounded-xl shadow-[0_0_18px_rgba(94,234,212,0.22)] hover:brightness-105 transition-all flex items-center justify-center space-x-1.5 cursor-pointer"
              >
                <Cpu className="w-4 h-4" />
                <span>APPLY RECOMMENDED SHAPE</span>
              </button>
            ) : (
              <span className="w-full py-2.5 bg-accent-blue/10 border border-accent-blue/30 text-accent-blue font-bold font-mono text-xs rounded-xl flex items-center justify-center space-x-1.5 text-center">
                <CheckCircle2 className="w-4 h-4 text-accent-success" />
                <span>CURRENT SHAPE IS AERODYNAMICALLY OPTIMAL</span>
              </span>
            )}
          </div>
        </SpatialGlassCard>

        {/* Right dashboard cards */}
        <div className="md:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4">
          
          <SpatialGlassCard variant="secondary" tiltStrength={2} className="p-4 flex flex-col justify-between space-y-3 rounded-2xl">
            <h4 className="text-[10px] font-mono text-text-dim uppercase font-bold tracking-wider">Sears-Haack Analysis</h4>
            <div>
              <span className="text-2xl font-mono font-black text-text-bright tabular-nums">{optResults.efficiencyImprovementPct.toFixed(1)}%</span>
              <span className="text-[10px] text-text-dim font-mono block mt-1">Total Drag Efficiency Gain rating calculated</span>
            </div>
            <p className="text-[11px] text-text-dim/85 font-sans leading-relaxed">
              Derived from supersonic thin-airfoil theory, the Sears-Haack body is the mathematical minimum for wave drag coefficient generation.
            </p>
          </SpatialGlassCard>

          <SpatialGlassCard variant="secondary" tiltStrength={2} className="p-4 flex flex-col justify-between space-y-3 rounded-2xl">
            <h4 className="text-[10px] font-mono text-text-dim uppercase font-bold tracking-wider">Launch Vehicle Advisory</h4>
            {currentShape === "conical" && (
              <div className="space-y-2">
                <div className="flex items-center space-x-1.5 text-accent-warning font-mono text-xs font-bold">
                  <AlertTriangle className="w-4 h-4" />
                  <span>Suboptimal Wave Drag</span>
                </div>
                <p className="text-[10px] text-text-dim/80 font-sans leading-tight">
                  Conical nosecones create sharp bow stagnation shock angles. Consider stepping up to Von Karman to yield better glide dynamics.
                </p>
              </div>
            )}
            {currentShape === "elliptical" && (
              <div className="space-y-2">
                <div className="flex items-center space-x-1.5 text-accent-danger font-mono text-xs font-bold">
                  <AlertTriangle className="w-4 h-4" />
                  <span>Supersonic Compression Risk</span>
                </div>
                <p className="text-[10px] text-text-dim/80 font-sans leading-tight">
                  Elliptical noses are optimal for subsonic speeds. At transonics they experience shock choke fronts. Switch shape to minimize.
                </p>
              </div>
            )}
            {currentShape === "ogive" && (
              <div className="space-y-2">
                <div className="flex items-center space-x-1.5 text-accent-blue font-mono text-xs font-bold">
                  <CheckCircle2 className="w-4 h-4 text-accent-success" />
                  <span>Well Rounded Choice</span>
                </div>
                <p className="text-[10px] text-text-dim/80 font-sans leading-tight">
                  Tangent ogives give balanced transonic coefficients. Highly reliable manufacturing shape for standard rocket configurations.
                </p>
              </div>
            )}
            {currentShape === "karman" && (
              <div className="space-y-2">
                <div className="flex items-center space-x-1.5 text-accent-success font-mono text-xs font-bold">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Aerodynamically Perfected</span>
                </div>
                <p className="text-[10px] text-text-dim/80 font-sans leading-tight">
                  Optimal boundary shock slip. Provides max apogee gains of + {optResults.estimatedApogeeIncrease}m under transonic regimes.
                </p>
              </div>
            )}
          </SpatialGlassCard>

        </div>

      </div>

      {/* Visual Bar Charts comparisons for drag coefficient etc */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        
        {/* Chart A: Drag Coefficient comparison */}
        <div className="liquid-glass-primary p-5">
          <h4 className="text-xs font-mono font-bold text-text-bright mb-4 flex items-center gap-1.5 uppercase">
            <BarChart3 className="w-4 h-4 text-accent-blue" />
            Nosecone Shapes vs Subsonic / Supersonic Drag Coefficient
          </h4>
          <div className="h-[210px] font-mono text-xs">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 10, right: 10, left: -25, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#21262d" />
                <XAxis dataKey="name" stroke="#8b949e" fontSize={10} />
                <YAxis stroke="#8b949e" fontSize={10} />
                <Tooltip
                  contentStyle={{ backgroundColor: "#0c111a", borderColor: "rgba(255,255,255,0.12)", borderRadius: "10px" }}
                  itemStyle={{ fontFamily: "monospace", fontSize: "11px" }}
                />
                <Legend iconSize={10} />
                <Bar dataKey="dragCoeff" fill="#7DD3FC" name="Aerodynamic Drag Coefficient (Cd)" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Chart B: Apogee Increase predictions comparisons */}
        <div className="liquid-glass-primary p-5">
          <h4 className="text-xs font-mono font-bold text-text-bright mb-4 flex items-center gap-1.5 uppercase">
            <BarChart3 className="w-4 h-4 text-accent-blue" />
            Predicted Apogee Altitude Relative Displacement
          </h4>
          <div className="h-[210px] font-mono text-xs">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 10, right: 10, left: -25, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#21262d" />
                <XAxis dataKey="name" stroke="#8b949e" fontSize={10} />
                <YAxis stroke="#8b949e" fontSize={10} />
                <Tooltip
                  contentStyle={{ backgroundColor: "#0c111a", borderColor: "rgba(255,255,255,0.12)", borderRadius: "10px" }}
                  itemStyle={{ fontFamily: "monospace", fontSize: "11px" }}
                />
                <Legend iconSize={10} />
                <Bar dataKey="apogeeGainM" fill="#5EEAD4" name="Est. Altitude Gain (meters)" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

      </div>

      {/* Comparative Raw Matrix Grid */}
      <div className="liquid-glass-primary p-5 text-xs font-mono tabular-nums">
        <h4 className="text-xs font-mono font-bold text-text-bright mb-3 uppercase">Geometry and Fluid Comparative Matrix</h4>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-white/10 text-text-dim text-[10px] uppercase">
                <th className="pb-2">Nosecone Design</th>
                <th className="pb-2">Drag (Cd)</th>
                <th className="pb-2">Estimated Drag Force</th>
                <th className="pb-2">Altitude Gain</th>
                <th className="pb-2">Downrange Change</th>
                <th className="pb-2">Symmetry Profile</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {optResults.comparisons.map((c) => (
                <tr key={c.type} className={`hover:bg-white/5 ${c.type === currentShape ? "bg-white/5 font-bold" : ""}`}>
                  <td className="py-3 text-text-bright flex items-center gap-1.5">
                    {c.name}
                    {c.type === currentShape && (
                      <span className="text-[9px] font-mono tracking-widest text-accent-blue bg-accent-blue/10 px-1.5 py-0.5 rounded border border-accent-blue/10">
                        ACTIVE
                      </span>
                    )}
                    {c.type === optResults.bestType && (
                      <span className="text-[9px] font-mono tracking-widest text-[#3FB950] bg-[#3FB950]/10 px-1.5 py-0.5 rounded border border-[#3FB950]/10">
                        BEST
                      </span>
                    )}
                  </td>
                  <td className="py-3 text-accent-blue">{c.cd.toFixed(4)}</td>
                  <td className="py-3">{Math.round(c.dragForce).toLocaleString()} N</td>
                  <td className={`py-3 ${c.apogeeGain >= 0 ? "text-accent-success" : "text-accent-danger"}`}>
                    {c.apogeeGain >= 0 ? `+` : ""}{c.apogeeGain} m
                  </td>
                  <td className="py-3">{c.rangeGain >= 0 ? `+` : ""}{c.rangeGain} m</td>
                  <td className="py-3 text-text-dim text-[10px] italic">
                    {c.type === "conical" && "Symmetric Cone, Slope Constant"}
                    {c.type === "ogive" && "Circular Curve, Stagnation Radius"}
                    {c.type === "karman" && "Minimum Sears-Haack Wave Profile"}
                    {c.type === "elliptical" && "Blunt Hemispherical Stroboten"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

    </div>
  );
}
