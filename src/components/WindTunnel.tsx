/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from "react";
import { RefreshCw, Sparkles, TrendingUp } from "lucide-react";
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts";
import { AerodynamicInputs, runWindTunnelSweep, WindTunnelSweepResults } from "../simulation/aerodynamics.ts";
import { SpatialGlassCard } from "./LiquidGlass";

interface WindTunnelProps {
  aeroInputs: AerodynamicInputs;
}

export default function WindTunnel({ aeroInputs }: WindTunnelProps) {
  const [speedLower, setSpeedLower] = useState<number>(10);
  const [speedUpper, setSpeedUpper] = useState<number>(350);
  const [aoaLower, setAoaLower] = useState<number>(0);
  const [aoaUpper, setAoaUpper] = useState<number>(15);
  
  const [isRunningSweep, setIsRunningSweep] = useState<boolean>(false);
  const [sweepResult, setSweepResult] = useState<WindTunnelSweepResults | null>(null);

  // Trigger virtual wind tunnel fluid solver sweep
  const triggerSimulationSweep = () => {
    setIsRunningSweep(true);
    // Give browser thread space to draw active spinners
    setTimeout(() => {
      try {
        const result = runWindTunnelSweep(
          aeroInputs,
          speedLower,
          speedUpper,
          aoaLower,
          aoaUpper
        );
        setSweepResult(result);
      } catch (err) {
        console.error("Wind tunnel simulation sweep failed", err);
      } finally {
        setIsRunningSweep(false);
      }
    }, 450);
  };

  // Perform initial auto run so tab has loaded data
  React.useEffect(() => {
    if (!sweepResult) {
      const initial = runWindTunnelSweep(aeroInputs, 10, 350, 0, 15);
      setSweepResult(initial);
    }
  }, [aeroInputs]);

  return (
    <div className="space-y-6">
      
      {/* Configuration & Trigger Block */}
      <div className="liquid-glass-primary p-5 relative">
        <div className="absolute top-0 right-10 py-1 px-3 bg-accent-blue/10 border-x border-b border-accent-blue/20 rounded-b-lg font-mono text-[9px] text-accent-blue flex items-center space-x-1 uppercase tracking-widest">
          <Sparkles className="w-2.5 h-2.5" />
          <span>VIRTUAL FLUID CHAMBER ACTIVE</span>
        </div>

        <div className="mb-4">
          <h3 className="text-sm font-mono font-bold text-white uppercase flex items-center">
            <RefreshCw className={`w-4 h-4 text-accent-blue mr-2 ${isRunningSweep ? "animate-spin" : ""}`} />
            Parametric Wind Tunnel Sweep Engine
          </h3>
          <p className="text-xs text-slate-400 mt-1 max-w-2xl font-sans">
            Configure bounds for velocity airblast sweeps and angles of attack. The solver runs multi-point CFD integrations to profile flight control stability, drag multipliers, and pitching moments.
          </p>
        </div>

        {/* Sweep Bounds Inputs */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 liquid-glass-dark p-4 rounded-xl font-mono text-xs tabular-nums">
          
          <div className="space-y-1">
            <label className="text-[10px] font-bold text-text-dim uppercase">Airspeed Lower Bound</label>
            <input
              type="number"
              min="5"
              max="150"
              value={speedLower}
              onChange={(e) => setSpeedLower(Math.max(5, parseInt(e.target.value) || 10))}
              className="glass-input w-full h-8 px-2"
            />
          </div>

          <div className="space-y-1">
            <label className="text-[10px] font-bold text-text-dim uppercase">Airspeed Upper Bound</label>
            <input
              type="number"
              min="150"
              max="500"
              value={speedUpper}
              onChange={(e) => setSpeedUpper(Math.max(150, parseInt(e.target.value) || 350))}
              className="glass-input w-full h-8 px-2"
            />
          </div>

          <div className="space-y-1">
            <label className="text-[10px] font-bold text-text-dim uppercase">Pitch Angle Lower Bound</label>
            <input
              type="number"
              min="0"
              max="5"
              value={aoaLower}
              onChange={(e) => setAoaLower(Math.max(0, parseFloat(e.target.value) || 0))}
              className="glass-input w-full h-8 px-2"
            />
          </div>

          <div className="space-y-1">
            <label className="text-[10px] font-bold text-text-dim uppercase">Pitch Angle Upper Bound</label>
            <input
              type="number"
              min="5"
              max="25"
              value={aoaUpper}
              onChange={(e) => setAoaUpper(Math.max(5, parseFloat(e.target.value) || 15))}
              className="glass-input w-full h-8 px-2"
            />
          </div>

        </div>

        {/* Action triggers */}
        <div className="mt-4 flex flex-col sm:flex-row items-center justify-between gap-4">
          <span className="text-[11px] font-mono text-text-dim/75 max-w-md italic">
            Solves lift-to-drag coefficients (L/D), Bernoulli pressure integrations, and aerodynamic centers.
          </span>
          <button
            type="button"
            onClick={triggerSimulationSweep}
            disabled={isRunningSweep}
            className="button-satin-active px-6 py-2.5 rounded-xl font-mono font-bold text-xs select-none tracking-wider w-full sm:w-auto cursor-pointer focus:outline-none uppercase disabled:opacity-50"
          >
            {isRunningSweep ? (
              <span className="flex items-center justify-center space-x-1.5">
                <span className="w-3 h-3 border-2 border-t-transparent border-bg-deep rounded-full animate-spin" />
                <span>BLASTING VIRTUAL WIND TUNNEL...</span>
              </span>
            ) : (
              <span>IGNITE SWEEP RUN</span>
            )}
          </button>
        </div>
      </div>

      {isRunningSweep && (
        <div className="w-full h-1 bg-white/5 rounded overflow-hidden">
          <div className="h-full bg-accent-blue animate-[progress_1s_infinite] w-2/5" />
        </div>
      )}

      {/* Sweep Results summary HUD grid */}
      {sweepResult && (
        <div className="grid grid-cols-2 md:grid-cols-5 gap-4 tabular-nums">
          
          <SpatialGlassCard variant="secondary" tiltStrength={2} className="p-4 flex flex-col justify-between space-y-2 font-mono rounded-xl">
            <span className="text-text-dim text-[9px] uppercase font-bold">Max Drag Force</span>
            <span className="text-accent-danger text-lg font-black block">{Math.round(sweepResult.maxDrag).toLocaleString()} N</span>
            <p className="text-[9px] text-text-dim/80">Occurs at speed upper boundary limit</p>
          </SpatialGlassCard>

          <SpatialGlassCard variant="secondary" tiltStrength={2} className="p-4 flex flex-col justify-between space-y-2 font-mono rounded-xl">
            <span className="text-text-dim text-[9px] uppercase font-bold">Max Lift Force</span>
            <span className="text-accent-success text-lg font-black block">{Math.round(sweepResult.maxLift).toLocaleString()} N</span>
            <p className="text-[9px] text-text-dim/80">Calculated under highest AoA pitch limit</p>
          </SpatialGlassCard>

          <SpatialGlassCard variant="secondary" tiltStrength={2} className="p-4 flex flex-col justify-between space-y-2 font-mono rounded-xl">
            <span className="text-text-dim text-[9px] uppercase font-bold">Peak Dyn Pressure</span>
            <span className="text-text-bright text-lg font-black block">{Math.round(sweepResult.peakDynamicPressure).toLocaleString()} Pa</span>
            <p className="text-[9px] text-text-dim/80">Dynamic q threshold bound check</p>
          </SpatialGlassCard>

          <SpatialGlassCard variant="secondary" tiltStrength={2} className="p-4 flex flex-col justify-between space-y-2 font-mono rounded-xl">
            <span className="text-text-dim text-[9px] uppercase font-bold">Critical Mach</span>
            <span className="text-accent-warning text-lg font-black block">M = {sweepResult.criticalMach}</span>
            <p className="text-[9px] text-text-dim/80">Transonic choke compressibility bounds</p>
          </SpatialGlassCard>

          <SpatialGlassCard variant="secondary" tiltStrength={2} className="p-4 flex flex-col justify-between space-y-2 font-mono rounded-xl col-span-2 md:col-span-1">
            <span className="text-text-dim text-[9px] uppercase font-bold">Most Efficient Speed</span>
            <span className="text-accent-blue text-sm font-black block">{sweepResult.mostEfficientSpeed} m/s</span>
            <p className="text-[9px] text-text-dim/80">Yields highest Lift-To-Drag ratio</p>
          </SpatialGlassCard>

        </div>
      )}

      {/* Charts Grid - 5 requested curves */}
      {sweepResult && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">

          {/* Curve 1: Drag Force vs Velocity */}
          <div className="liquid-glass-primary p-5">
            <h4 className="text-xs font-mono font-bold text-text-bright mb-4 flex items-center gap-1.5 uppercase">
              <TrendingUp className="w-4 h-4 text-accent-danger" />
              1. Aerodynamic Drag Force vs Speed (Sweep)
            </h4>
            <div className="h-44 text-xs font-mono">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={sweepResult.sweepPoints} margin={{ top: 5, right: 10, left: -20, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#21262d" />
                  <XAxis dataKey="velocity" stroke="#8b949e" label={{ value: "m/s", position: "insideBottomRight", offset: -5 }} fontSize={9} />
                  <YAxis stroke="#8b949e" fontSize={9} />
                  <Tooltip contentStyle={{ backgroundColor: "#0c111a", borderColor: "rgba(255,255,255,0.12)", borderRadius: "10px" }} />
                  <Line type="monotone" dataKey="dragForce" stroke="#F85149" strokeWidth={1.8} dot={false} name="Drag Force (N)" />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Curve 2: Lift Force vs Velocity */}
          <div className="liquid-glass-primary p-5">
            <h4 className="text-xs font-mono font-bold text-text-bright mb-4 flex items-center gap-1.5 uppercase">
              <TrendingUp className="w-4 h-4 text-accent-success" />
              2. Aerodynamic Lift Force vs Speed (Sweep)
            </h4>
            <div className="h-44 text-xs font-mono">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={sweepResult.sweepPoints} margin={{ top: 5, right: 10, left: -20, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#21262d" />
                  <XAxis dataKey="velocity" stroke="#8b949e" fontSize={9} />
                  <YAxis stroke="#8b949e" fontSize={9} />
                  <Tooltip contentStyle={{ backgroundColor: "#0c111a", borderColor: "rgba(255,255,255,0.12)", borderRadius: "10px" }} />
                  <Line type="monotone" dataKey="liftForce" stroke="#5EEAD4" strokeWidth={1.8} dot={false} name="Lift Force (N)" />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Curve 3: Dynamic Pressure vs Velocity */}
          <div className="liquid-glass-primary p-5">
            <h4 className="text-xs font-mono font-bold text-text-bright mb-4 flex items-center gap-1.5 uppercase">
              <TrendingUp className="w-4 h-4 text-white" />
              3. Dynamic Pressure (q) vs Speed (Sweep)
            </h4>
            <div className="h-44 text-xs font-mono">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={sweepResult.sweepPoints} margin={{ top: 5, right: 10, left: -20, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#21262d" />
                  <XAxis dataKey="velocity" stroke="#8b949e" fontSize={9} />
                  <YAxis stroke="#8b949e" fontSize={9} />
                  <Tooltip contentStyle={{ backgroundColor: "#0c111a", borderColor: "rgba(255,255,255,0.12)", borderRadius: "10px" }} />
                  <Line type="monotone" dataKey="dynamicPressure" stroke="#f2f2f2" strokeWidth={1.8} dot={false} name="Pressure (Pa)" />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Curve 4: Stability Margin vs Velocity */}
          <div className="liquid-glass-primary p-5">
            <h4 className="text-xs font-mono font-bold text-text-bright mb-4 flex items-center gap-1.5 uppercase">
              <TrendingUp className="w-4 h-4 text-accent-warning" />
              4. Pitching Stability Margin over Speed
            </h4>
            <div className="h-44 text-xs font-mono">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={sweepResult.sweepPoints} margin={{ top: 5, right: 10, left: -20, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#21262d" />
                  <XAxis dataKey="velocity" stroke="#8b949e" fontSize={9} />
                  <YAxis stroke="#8b949e" fontSize={9} />
                  <Tooltip contentStyle={{ backgroundColor: "#0c111a", borderColor: "rgba(255,255,255,0.12)", borderRadius: "10px" }} />
                  <Line type="monotone" dataKey="stabilityMargin" stroke="#D29922" strokeWidth={1.8} dot={false} name="Margin (Calibers)" />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Curve 5: Lift-to-Drag Ratio */}
          <div className="liquid-glass-primary p-5 col-span-1 lg:col-span-2">
            <h4 className="text-xs font-mono font-bold text-text-bright mb-4 flex items-center gap-1.5 uppercase">
              <TrendingUp className="w-4 h-4 text-accent-blue" />
              5. Lift-to-Drag Ratio Efficiency Envelope (L/D) vs Speed
            </h4>
            <div className="h-44 text-xs font-mono">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart
                  data={sweepResult.sweepPoints.map((p) => ({
                    velocity: p.velocity,
                    ldRatio: parseFloat((p.liftForce / Math.max(0.1, p.dragForce)).toFixed(3))
                  }))}
                  margin={{ top: 5, right: 10, left: -22, bottom: 5 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#21262d" />
                  <XAxis dataKey="velocity" stroke="#8b949e" fontSize={9} />
                  <YAxis stroke="#8b949e" fontSize={9} />
                  <Tooltip contentStyle={{ backgroundColor: "#0c111a", borderColor: "rgba(255,255,255,0.12)", borderRadius: "10px" }} />
                  <Line type="monotone" dataKey="ldRatio" stroke="#7DD3FC" strokeWidth={2} dot={true} name="L/D Ratio" />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>

        </div>
      )}

    </div>
  );
}
