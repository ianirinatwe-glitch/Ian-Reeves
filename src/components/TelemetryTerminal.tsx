/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo, useRef, useEffect } from "react";
import { Terminal, ArrowRight, Play, Download, RotateCcw, Compass } from "lucide-react";
import { RocketParameters, SimulationResult } from "../simulation/types";

export type WorkstationTabId =
  | "trajectory"
  | "saved"
  | "cfd"
  | "windtunnel"
  | "reports"
  | "drive"
  | "account"
  | "blueprint"
  | "optimization";

export type TrajectorySubTabId = "charts" | "terminal" | "montecarlo";

interface TelemetryTerminalProps {
  simResult: SimulationResult | null;
  params: RocketParameters;
  activePreset: string;
  onNavigateModule: (tab: WorkstationTabId, subTab?: TrajectorySubTabId) => void;
  onRunSimulation: () => void;
  onExportCSV: () => void;
}

interface LogEntry {
  id: number;
  tag: string;
  message: string;
  tone?: "info" | "accent" | "warn";
}

export const TelemetryTerminal: React.FC<TelemetryTerminalProps> = ({
  simResult,
  params,
  activePreset,
  onNavigateModule,
  onRunSimulation,
  onExportCSV,
}) => {
  const [commandInput, setCommandInput] = useState("");
  const [customLogs, setCustomLogs] = useState<LogEntry[]>([
    {
      id: 1,
      tag: "SYS_READY",
      message: "Telemetry navigation terminal online. Type 'help' for commands.",
      tone: "accent",
    },
  ]);
  const logContainerRef = useRef<HTMLDivElement>(null);

  const flightMetrics = useMemo(() => {
    if (!simResult || !simResult.telemetry || simResult.telemetry.length === 0) {
      return null;
    }

    const pts = simResult.telemetry;
    let maxQ = 0;
    let maxQTime = 0;
    let maxQAlt = 0;
    let railClearTime: number | null = null;
    let machOneTime: number | null = null;

    for (const pt of pts) {
      const q = 0.5 * pt.density * pt.velocity * pt.velocity;
      if (q > maxQ) {
        maxQ = q;
        maxQTime = pt.time;
        maxQAlt = pt.altitude;
      }
      if (railClearTime === null && pt.altitude >= params.railLength) {
        railClearTime = pt.time;
      }
      if (machOneTime === null && pt.mach >= 1.0) {
        machOneTime = pt.time;
      }
    }

    const sampledRows = [];
    const stride = Math.max(1, Math.floor(pts.length / 40));
    for (let i = 0; i < pts.length; i += stride) {
      sampledRows.push(pts[i]);
    }
    const last = pts[pts.length - 1];
    if (sampledRows[sampledRows.length - 1]?.time !== last.time) {
      sampledRows.push(last);
    }

    return {
      maxQ,
      maxQTime,
      maxQAlt,
      railClearTime,
      machOneTime,
      sampledRows,
    };
  }, [simResult, params.railLength]);

  const phaseLogs = useMemo<LogEntry[]>(() => {
    if (!simResult || !flightMetrics) return [];
    const { summary } = simResult;
    const entries: LogEntry[] = [
      {
        id: 100,
        tag: "T+0.00s",
        message: `IGNITION_LOCK: Preset=${activePreset.toUpperCase()} | Thrust=${params.thrust}N | Rail=${params.launchAngle}deg`,
        tone: "accent",
      },
    ];

    if (flightMetrics.railClearTime !== null) {
      entries.push({
        id: 101,
        tag: `T+${flightMetrics.railClearTime.toFixed(2)}s`,
        message: `RAIL_CLEARANCE: Airframe cleared ${params.railLength}m guide rail`,
      });
    }

    if (flightMetrics.machOneTime !== null) {
      entries.push({
        id: 102,
        tag: `T+${flightMetrics.machOneTime.toFixed(2)}s`,
        message: `MACH_1_CROSSING: Vehicle entered supersonic regime (Peak Mach ${summary.maxMach})`,
        tone: "warn",
      });
    }

    entries.push({
      id: 103,
      tag: `T+${flightMetrics.maxQTime.toFixed(2)}s`,
      message: `MAX_Q_PEAK: ${(flightMetrics.maxQ / 1000).toFixed(2)} kPa dynamic pressure at ${flightMetrics.maxQAlt.toFixed(0)}m`,
    });

    entries.push({
      id: 104,
      tag: `T+${params.burnTime.toFixed(2)}s`,
      message: `MECO_BURNOUT: Alt=${summary.burnoutAltitude.toFixed(1)}m | Vel=${summary.burnoutVelocity.toFixed(1)}m/s`,
    });

    entries.push({
      id: 105,
      tag: `T+${summary.apogeeTime.toFixed(2)}s`,
      message: `APOGEE_REACHED: Peak altitude ${summary.maxAltitude.toLocaleString()}m MSL`,
      tone: "accent",
    });

    entries.push({
      id: 106,
      tag: `T+${summary.flightDuration.toFixed(2)}s`,
      message: `IMPACT_CORRIDOR: Downrange ${summary.range.toLocaleString()}m (${summary.hasImpacted ? "Touchdown confirmed" : "Solver horizon"})`,
    });

    return entries;
  }, [simResult, flightMetrics, activePreset, params]);

  useEffect(() => {
    if (logContainerRef.current) {
      logContainerRef.current.scrollTop = logContainerRef.current.scrollHeight;
    }
  }, [customLogs]);

  const appendLog = (tag: string, message: string, tone: LogEntry["tone"] = "info") => {
    setCustomLogs((prev) => [
      ...prev.slice(-30),
      { id: Date.now() + Math.random(), tag, message, tone },
    ]);
  };

  const executeCommand = (rawCmd: string) => {
    const cmd = rawCmd.trim().toLowerCase();
    if (!cmd) return;

    appendLog("CMD", `> ${rawCmd.trim()}`);

    if (cmd === "help" || cmd === "?") {
      appendLog(
        "HELP",
        "Commands: status | apogee | maxq | burnout | run | export | clear | goto <plots|montecarlo|cfd|windtunnel|scanner|optimizer|saved|reports|drive|account>",
        "accent"
      );
      return;
    }

    if (cmd === "clear" || cmd === "cls") {
      setCustomLogs([
        {
          id: Date.now(),
          tag: "SYS_CLEAR",
          message: "Terminal buffer cleared. Type 'help' for navigation & telemetry commands.",
          tone: "accent",
        },
      ]);
      return;
    }

    if (cmd === "run" || cmd === "ignite") {
      onRunSimulation();
      appendLog("SOLVER", "Trajectory ODE integration re-executed cleanly.", "accent");
      return;
    }

    if (cmd === "export" || cmd === "csv") {
      if (!simResult) {
        appendLog("ERR", "No telemetry dataset loaded. Run simulation first.", "warn");
      } else {
        onExportCSV();
        appendLog("EXPORT", `Generated telemetry CSV (${simResult.telemetry.length} frames).`, "accent");
      }
      return;
    }

    if (cmd === "status" || cmd === "summary") {
      if (!simResult) {
        appendLog("STATUS", "Solver idle. Run simulation to populate telemetry.", "warn");
      } else {
        const s = simResult.summary;
        appendLog(
          "STATUS",
          `Apogee=${s.maxAltitude}m | Vmax=${s.maxVelocity}m/s (M${s.maxMach}) | Duration=${s.flightDuration}s | Range=${s.range}m`,
          "accent"
        );
      }
      return;
    }

    if (cmd === "apogee") {
      if (!simResult) {
        appendLog("ERR", "Telemetry unavailable. Run simulation first.", "warn");
      } else {
        appendLog(
          "APOGEE",
          `Peak ${simResult.summary.maxAltitude.toLocaleString()} m reached at T+${simResult.summary.apogeeTime} s`,
          "accent"
        );
      }
      return;
    }

    if (cmd === "maxq") {
      if (!flightMetrics) {
        appendLog("ERR", "Telemetry unavailable. Run simulation first.", "warn");
      } else {
        appendLog(
          "MAX_Q",
          `Peak Dynamic Pressure ${(flightMetrics.maxQ / 1000).toFixed(2)} kPa at T+${flightMetrics.maxQTime.toFixed(2)}s (${flightMetrics.maxQAlt.toFixed(1)}m)`,
          "accent"
        );
      }
      return;
    }

    if (cmd === "burnout" || cmd === "meco") {
      if (!simResult) {
        appendLog("ERR", "Telemetry unavailable. Run simulation first.", "warn");
      } else {
        appendLog(
          "MECO",
          `Burnout at T+${params.burnTime}s -> Alt ${simResult.summary.burnoutAltitude}m | Vel ${simResult.summary.burnoutVelocity}m/s`,
          "accent"
        );
      }
      return;
    }

    const navTarget = cmd.replace(/^(goto|open|nav)\s+/, "");
    const routeMap: Record<string, { tab: WorkstationTabId; subTab?: TrajectorySubTabId; label: string }> = {
      plots: { tab: "trajectory", subTab: "charts", label: "Dynamic Flight Plots" },
      charts: { tab: "trajectory", subTab: "charts", label: "Dynamic Flight Plots" },
      trajectory: { tab: "trajectory", subTab: "charts", label: "Trajectory Solver" },
      montecarlo: { tab: "trajectory", subTab: "montecarlo", label: "Stochastic Monte Carlo" },
      mc: { tab: "trajectory", subTab: "montecarlo", label: "Stochastic Monte Carlo" },
      cfd: { tab: "cfd", label: "Recent CFD Studies" },
      windtunnel: { tab: "windtunnel", label: "Wind Tunnel Checks" },
      wind: { tab: "windtunnel", label: "Wind Tunnel Checks" },
      scanner: { tab: "blueprint", label: "Omega Scanner" },
      blueprint: { tab: "blueprint", label: "Omega Scanner" },
      optimizer: { tab: "optimization", label: "AI Optimization Terminal" },
      optimization: { tab: "optimization", label: "AI Optimization Terminal" },
      gnc: { tab: "optimization", label: "AI Optimization Terminal" },
      saved: { tab: "saved", label: "Saved Designs" },
      reports: { tab: "reports", label: "Flight Reports" },
      drive: { tab: "drive", label: "Google Drive Space" },
      account: { tab: "account", label: "Account Controls" },
    };

    const route = routeMap[navTarget];
    if (route) {
      appendLog("NAV_ROUTING", `Switching viewport to ${route.label}...`, "accent");
      onNavigateModule(route.tab, route.subTab);
      return;
    }

    appendLog("ERR", `Unrecognized command '${rawCmd.trim()}'. Type 'help' for valid telemetry & navigation commands.`, "warn");
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    executeCommand(commandInput);
    setCommandInput("");
  };

  return (
    <div className="space-y-6">
      {/* Interactive Telemetry & Navigation Terminal */}
      <div className="liquid-glass-dark rounded-2xl overflow-hidden flex flex-col">
        <div className="bg-white/[0.03] px-4 py-3 border-b border-white/10 flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
          <div className="flex items-center space-x-2">
            <Terminal className="w-4 h-4 text-accent-blue" />
            <span className="text-text-bright font-bold tracking-wider uppercase">
              Telemetry Navigation Terminal
            </span>
            <span className="text-[10px] text-text-dim tabular-nums">
              {simResult ? `${simResult.telemetry.length} Frames` : "Idle"}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => executeCommand("status")}
              className="button-satin px-2.5 py-1 rounded-lg text-[10px] text-text-bright cursor-pointer whitespace-nowrap shrink-0"
            >
              Summary
            </button>
            <button
              type="button"
              onClick={() => executeCommand("maxq")}
              className="button-satin px-2.5 py-1 rounded-lg text-[10px] text-text-bright cursor-pointer whitespace-nowrap shrink-0"
            >
              Max-Q
            </button>
            <button
              type="button"
              onClick={() => onNavigateModule("trajectory", "charts")}
              className="px-2.5 py-1 bg-accent-blue/15 hover:bg-accent-blue/25 border border-accent-blue/30 rounded-lg text-[10px] text-accent-blue font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 flex items-center space-x-1"
            >
              <span>Plots</span>
              <ArrowRight className="w-3 h-3" />
            </button>
            <button
              type="button"
              onClick={() => onNavigateModule("optimization")}
              className="button-satin px-2.5 py-1 rounded-lg text-[10px] text-text-dim hover:text-text-bright cursor-pointer whitespace-nowrap shrink-0 flex items-center space-x-1"
            >
              <Compass className="w-3 h-3" />
              <span>GNC Optimizer</span>
            </button>
            <button
              type="button"
              onClick={() => executeCommand("clear")}
              title="Clear terminal buffer"
              className="p-1.5 text-text-dim hover:text-text-bright transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div
          ref={logContainerRef}
          className="p-4 font-mono text-xs space-y-1.5 max-h-72 overflow-y-auto bg-black/35"
        >
          {phaseLogs.map((entry) => (
            <div key={entry.id} className="flex items-start gap-3 leading-relaxed">
              <span className="text-text-dim/60 shrink-0 tabular-nums w-20">{entry.tag}</span>
              <span
                className={
                  entry.tone === "accent"
                    ? "text-accent-blue font-medium"
                    : entry.tone === "warn"
                    ? "text-amber-400"
                    : "text-text-bright/90"
                }
              >
                {entry.message}
              </span>
            </div>
          ))}

          {phaseLogs.length > 0 && customLogs.length > 0 && (
            <div className="border-t border-white/5 my-2" />
          )}

          {customLogs.map((entry) => (
            <div key={entry.id} className="flex items-start gap-3 leading-relaxed">
              <span className="text-text-dim/60 shrink-0 tabular-nums w-20">{entry.tag}</span>
              <span
                className={
                  entry.tone === "accent"
                    ? "text-accent-blue"
                    : entry.tone === "warn"
                    ? "text-amber-400"
                    : "text-text-bright"
                }
              >
                {entry.message}
              </span>
            </div>
          ))}
        </div>

        <form
          onSubmit={handleSubmit}
          className="border-t border-white/10 bg-black/45 px-4 py-2.5 flex items-center gap-2"
        >
          <span className="font-mono text-xs text-accent-blue font-bold select-none">OMEGA&gt;</span>
          <input
            type="text"
            value={commandInput}
            onChange={(e) => setCommandInput(e.target.value)}
            placeholder="Enter command (help, status, maxq, goto cfd, goto plots, goto optimizer, run, export)..."
            aria-label="Telemetry navigation terminal command"
            className="flex-1 bg-transparent text-xs font-mono text-text-bright placeholder:text-text-dim/40 focus:outline-none"
          />
          <button
            type="submit"
            className="button-satin-active px-3.5 py-1 rounded-lg font-mono font-bold text-[11px] transition-all cursor-pointer whitespace-nowrap shrink-0"
          >
            Execute
          </button>
        </form>
      </div>

      {/* Quick Action Strip & Sampled Telemetry Matrix */}
      <div className="liquid-glass-primary p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3">
          <div>
            <h3 className="text-xs font-mono font-bold text-text-bright uppercase tracking-wider">
              Flight Telemetry Matrix
            </h3>
            <p className="text-[11px] text-text-dim mt-0.5">
              Downsampled state vectors across ignition, burnout, apogee, and touchdown.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onRunSimulation}
              className="button-satin px-3 py-1.5 text-text-bright rounded-lg font-mono text-[11px] flex items-center space-x-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Play className="w-3 h-3 text-accent-blue" />
              <span>Re-Run Solver</span>
            </button>
            <button
              type="button"
              onClick={onExportCSV}
              disabled={!simResult}
              className="button-satin disabled:opacity-40 px-3 py-1.5 text-text-bright rounded-lg font-mono text-[11px] flex items-center space-x-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Download className="w-3 h-3 text-accent-blue" />
              <span>Export CSV</span>
            </button>
          </div>
        </div>

        {!flightMetrics ? (
          <div className="py-10 text-center text-xs font-mono text-text-dim border border-dashed border-white/10 rounded-xl">
            No telemetry frames available. Click Ignite Solver to compute trajectory data.
          </div>
        ) : (
          <div className="overflow-x-auto max-h-72 overflow-y-auto border border-white/10 rounded-xl bg-black/25">
            <table className="w-full text-left border-collapse font-mono text-[11px] tabular-nums">
              <thead className="bg-[#0B1018]/95 sticky top-0 text-text-dim uppercase text-[10px]">
                <tr>
                  <th className="py-2.5 px-3 border-b border-white/10">Time (s)</th>
                  <th className="py-2.5 px-3 border-b border-white/10">Altitude (m)</th>
                  <th className="py-2.5 px-3 border-b border-white/10">Velocity (m/s)</th>
                  <th className="py-2.5 px-3 border-b border-white/10">Mach</th>
                  <th className="py-2.5 px-3 border-b border-white/10">Accel (m/s²)</th>
                  <th className="py-2.5 px-3 border-b border-white/10">Downrange (m)</th>
                  <th className="py-2.5 px-3 border-b border-white/10">Drag (N)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {flightMetrics.sampledRows.map((pt, idx) => (
                  <tr key={idx} className="hover:bg-white/[0.04] transition-colors">
                    <td className="py-1.5 px-3 text-accent-blue">{pt.time.toFixed(2)}</td>
                    <td className="py-1.5 px-3 text-text-bright">{pt.altitude.toFixed(1)}</td>
                    <td className="py-1.5 px-3 text-text-bright">{pt.velocity.toFixed(1)}</td>
                    <td className="py-1.5 px-3 text-text-dim">{pt.mach.toFixed(2)}</td>
                    <td className="py-1.5 px-3 text-text-dim">{pt.acceleration.toFixed(1)}</td>
                    <td className="py-1.5 px-3 text-text-dim">{pt.downrange.toFixed(1)}</td>
                    <td className="py-1.5 px-3 text-text-dim">{pt.dragForce.toFixed(1)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
