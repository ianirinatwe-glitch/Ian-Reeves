import React, { useState, useEffect } from "react";
import {
  Rocket,
  Terminal,
  ArrowRight,
  ChevronRight,
  ExternalLink,
  Flame,
  Sparkles,
  Zap,
  SlidersHorizontal,
  Wind,
  Gauge,
  FileText,
  Cloud,
  Settings,
  X,
} from "lucide-react";
import { CosmicBackground } from "./CosmicBackground";
import {
  SpatialGlassCard,
  FollowText,
  GlassShatterSurface,
} from "./LiquidGlass";

interface LandingViewProps {
  onEnterWorkstation: (tab?: string) => void;
}

export function LandingView({ onEnterWorkstation }: LandingViewProps) {
  const [activeStarColor, setActiveStarColor] = useState("#7DD3FC");
  const [gridIntensity, setGridIntensity] = useState(0.4);
  const [isWarping, setIsWarping] = useState(false);
  const [warpNoticeVisible, setWarpNoticeVisible] = useState(false);
  const [streamPaused, setStreamPaused] = useState(false);
  const [terminalCmd, setTerminalCmd] = useState("");
  const [activeLogs, setActiveLogs] = useState<string[]>([
    "SYS_INIT: Project Omega GNC Core loaded",
    "RX_LOCK: Telemetry carrier signal locked at 142.8 MHz",
  ]);

  const [telemetry, setTelemetry] = useState({
    altitude: 124500,
    velocity: 2840,
    fuelFlow: 94.2,
    dynamicPressure: 142.8,
    sysStatus: "OPTIMAL",
    pitchAngle: 42.1,
  });

  useEffect(() => {
    if (streamPaused) return;
    const interval = setInterval(() => {
      setTelemetry((prev) => {
        const altDelta = prev.velocity * (isWarping ? 0.8 : 0.1);
        const velDelta = (Math.random() - 0.45) * (isWarping ? 45 : 5);
        const pressureDelta = (Math.random() - 0.5) * 0.8;
        const nextAlt = parseFloat((prev.altitude + altDelta).toFixed(1));
        const nextPitch = parseFloat(
          Math.max(0, prev.pitchAngle - 0.02).toFixed(3)
        );

        if (Math.random() > 0.85) {
          const events = [
            `PITCH_CORRECTION: Adjusted pitch vector to ${nextPitch}°`,
            "SOLVER_METRIC: Running 4th-order Runge-Kutta iteration",
            `TELEMETRY_TX: Altitude reading normal [${nextAlt.toFixed(0)}m]`,
            "GRID_ALIGN: Stabilizing flight trajectory alignment",
            "REYNOLDS_DRAG: Recalculating boundary flow layers",
            "DRIVE_SYNC: Cloud handshake protocol optimal",
          ];
          const log = events[Math.floor(Math.random() * events.length)];
          setActiveLogs((logs) => [log, ...logs.slice(0, 5)]);
        }

        return {
          altitude: nextAlt,
          velocity: parseFloat((prev.velocity + velDelta).toFixed(1)),
          fuelFlow:
            prev.altitude > 180000
              ? 0.0
              : parseFloat((94.2 + (Math.random() - 0.5) * 0.4).toFixed(2)),
          dynamicPressure: parseFloat(
            Math.max(0, prev.dynamicPressure + pressureDelta).toFixed(2)
          ),
          sysStatus: prev.altitude > 200000 ? "ORBIT_ENTRY" : "OPTIMAL",
          pitchAngle: nextPitch,
        };
      });
    }, 100);
    return () => clearInterval(interval);
  }, [isWarping, streamPaused]);

  const handleLaunch = (tab?: string) => {
    const targetTab = typeof tab === "string" ? tab : undefined;
    setIsWarping(true);
    setActiveLogs((prev) => [
      "WARP_ENGAGED: Ignition sequences active. Opening workstation.",
      ...prev.slice(0, 5),
    ]);
    setTimeout(() => {
      setIsWarping(false);
      onEnterWorkstation(targetTab);
    }, 850);
  };

  const handleTerminalCommand = (e: React.FormEvent) => {
    e.preventDefault();
    const raw = terminalCmd.trim();
    if (!raw) return;
    const cmd = raw.toLowerCase();
    setTerminalCmd("");

    if (cmd === "clear" || cmd === "cls") {
      setActiveLogs([
        "SYS_CLEAR: Console buffer reset. Type 'help' for commands.",
      ]);
      return;
    }

    if (cmd === "help" || cmd === "?") {
      setActiveLogs((prev) => [
        "CMD_HELP: status | clear | open <trajectory|terminal|montecarlo|cfd|windtunnel|reports|gnc|saved|drive|account>",
        ...prev.slice(0, 5),
      ]);
      return;
    }

    if (cmd === "status") {
      setActiveLogs((prev) => [
        `STATUS: Alt=${telemetry.altitude.toFixed(0)}m | Vel=${telemetry.velocity.toFixed(1)}m/s | Pitch=${telemetry.pitchAngle}°`,
        ...prev.slice(0, 5),
      ]);
      return;
    }

    const navTarget = cmd.replace(/^(open|goto|nav)\s+/, "");
    const routeMap: Record<string, string> = {
      trajectory: "trajectory",
      plots: "trajectory",
      terminal: "telemetry-terminal",
      telemetry: "telemetry-terminal",
      montecarlo: "montecarlo",
      mc: "montecarlo",
      cfd: "cfd",
      windtunnel: "windtunnel",
      wind: "windtunnel",
      scanner: "blueprint",
      blueprint: "blueprint",
      gnc: "optimization",
      optimizer: "optimization",
      optimization: "optimization",
      saved: "saved",
      reports: "reports",
      drive: "drive",
      account: "account",
    };

    const mapped = routeMap[navTarget];
    if (mapped) {
      setActiveLogs((prev) => [
        `NAV_ROUTE: Routing directly to [${mapped}] module...`,
        ...prev.slice(0, 5),
      ]);
      handleLaunch(mapped);
      return;
    }

    setActiveLogs((prev) => [
      `CMD_ERR: Unknown command '${raw}'. Type 'help' for navigation commands.`,
      ...prev.slice(0, 5),
    ]);
  };

  return (
    <div className="min-h-screen bg-[#06080D] text-[#94A3B8] font-sans antialiased relative selection:bg-sky-300/20 flex flex-col justify-between overflow-x-hidden">
      <CosmicBackground
        warpActive={isWarping}
        gridIntensity={gridIntensity}
        starColor={activeStarColor}
      />

      {/* Ambient spatial depth glows */}
      <div
        aria-hidden="true"
        className="fixed top-[-12%] left-[12%] w-[560px] h-[560px] rounded-full bg-sky-400/[0.045] blur-[140px] pointer-events-none animate-ambient-drift"
      />
      <div
        aria-hidden="true"
        className="fixed bottom-[-14%] right-[8%] w-[520px] h-[520px] rounded-full bg-[#D4C4AE]/[0.035] blur-[150px] pointer-events-none"
      />

      {/* FLOATING LIQUID GLASS NAVIGATION BAR */}
      <header className="sticky top-3 z-50 px-4 sm:px-6 lg:px-8 pointer-events-none">
        <div className="max-w-7xl mx-auto pointer-events-auto">
          <div className="liquid-glass-floating px-4 sm:px-6 h-16 flex items-center justify-between">
            <div className="flex items-center space-x-3">
              <div className="h-9 w-9 rounded-xl border border-white/15 bg-white/[0.04] flex items-center justify-center text-[#7DD3FC] relative group">
                <Rocket className="w-4 h-4 group-hover:rotate-45 transition-transform duration-500" />
              </div>
              <div className="flex flex-col">
                <span className="text-[#F8FAFC] text-sm tracking-widest font-bold uppercase font-mono">
                  PROJECT OMEGA
                </span>
                <span className="text-[9px] text-[#D4C4AE] tracking-wider uppercase font-medium">
                  Spaceflight Dynamics Lab
                </span>
              </div>
            </div>

            <nav className="hidden md:flex items-center space-x-7 text-xs font-medium text-[#94A3B8]">
              <a
                href="#telemetry"
                className="hover:text-[#F8FAFC] transition-colors uppercase tracking-wider whitespace-nowrap shrink-0"
              >
                Telemetry Feed
              </a>
              <a
                href="#capabilities"
                className="hover:text-[#F8FAFC] transition-colors uppercase tracking-wider whitespace-nowrap shrink-0"
              >
                Orbital Capabilities
              </a>
              <div className="h-4 w-px bg-white/10" />
              <span className="text-[10px] font-mono text-[#7DD3FC] tracking-wider uppercase whitespace-nowrap">
                6-DOF Solver Ready
              </span>
            </nav>

            <div className="flex items-center space-x-3">
              <button
                type="button"
                onClick={() => handleLaunch()}
                className="button-satin px-4 py-2 text-xs font-semibold rounded-xl tracking-wider uppercase cursor-pointer whitespace-nowrap shrink-0"
              >
                Sign In
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* MAIN HERO & HYBRID DASHBOARD */}
      <main className="max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-12 md:py-16 flex-1 flex flex-col justify-center space-y-14 relative z-20">
        {/* Compact Spatial Visualizer Calibration Bar */}
        <div className="max-w-xl mx-auto w-full space-y-3">
          <SpatialGlassCard
            variant="secondary"
            tiltStrength={1.5}
            className="px-4 py-3 flex flex-wrap items-center justify-between gap-4"
          >
            <div className="flex items-center space-x-2 text-xs">
              <SlidersHorizontal className="w-4 h-4 text-[#7DD3FC]" />
              <span className="font-mono text-[10px] uppercase font-bold text-[#F8FAFC] tracking-wider">
                Spatial Environment Spectrum
              </span>
            </div>
            <div className="flex items-center space-x-3">
              <div className="flex space-x-2">
                {[
                  { name: "Ice Telemetry Blue", hex: "#7DD3FC" },
                  { name: "Champagne Titanium", hex: "#D4C4AE" },
                  { name: "Cool Silver", hex: "#CBD5E1" },
                  { name: "Propulsion Crimson", hex: "#F43F5E" },
                ].map((color) => (
                  <button
                    key={color.hex}
                    type="button"
                    onClick={() => setActiveStarColor(color.hex)}
                    className={`w-3.5 h-3.5 rounded-full cursor-pointer transition-all ${
                      activeStarColor === color.hex
                        ? "ring-2 ring-offset-2 ring-offset-[#06080D] ring-white/80 scale-110"
                        : "opacity-60 hover:opacity-100"
                    }`}
                    style={{ backgroundColor: color.hex }}
                    title={`${color.name} Spectrum`}
                  />
                ))}
              </div>
              <div className="h-4 w-px bg-white/10" />
              <button
                type="button"
                onClick={() =>
                  setGridIntensity((prev) =>
                    prev === 0 ? 0.4 : prev === 0.4 ? 0.8 : 0
                  )
                }
                className="text-[9px] font-mono border border-white/10 hover:border-sky-300/35 bg-black/40 px-2.5 py-1 rounded-lg text-[#94A3B8] hover:text-[#F8FAFC] cursor-pointer transition-all"
              >
                GRID:{" "}
                {gridIntensity === 0
                  ? "OFF"
                  : gridIntensity === 0.4
                  ? "CALIBRATED"
                  : "HIGH"}
              </button>
            </div>
          </SpatialGlassCard>

          {/* Dismissible Warp Ignition Notice using Glass Shatter transition */}
          <GlassShatterSurface
            visible={warpNoticeVisible}
            onExited={() => setWarpNoticeVisible(false)}
          >
            <div className="liquid-glass-floating px-4 py-2.5 flex items-center justify-between gap-3 text-xs font-mono text-sky-100">
              <span>
                Spatial velocity test pulse active — starfield carrier calibrated.
              </span>
              <button
                type="button"
                onClick={() => setWarpNoticeVisible(false)}
                className="p-1 rounded-lg hover:bg-white/10 text-text-dim hover:text-text-bright cursor-pointer"
                aria-label="Dismiss pulse alert"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </GlassShatterSurface>
        </div>

        {/* Hero Split Layout */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
          <div className="lg:col-span-7 space-y-8">
            <button
              type="button"
              className="button-satin inline-flex items-center space-x-2 rounded-lg px-3.5 py-1.5 text-[10px] font-mono tracking-widest uppercase cursor-pointer"
              style={{
                borderColor: `${activeStarColor}40`,
                color: activeStarColor,
              }}
              onClick={() => {
                setIsWarping(true);
                setWarpNoticeVisible(true);
                setTimeout(() => setIsWarping(false), 850);
              }}
            >
              <Flame className="w-3.5 h-3.5" />
              <span>Orbital Departure Spec · Trigger Velocity Pulse</span>
            </button>

            <div className="space-y-4">
              <FollowText as="div" strength={3.5}>
                <h1 className="text-4xl sm:text-5xl lg:text-6xl text-[#F8FAFC] tracking-tight leading-[1.06] font-bold font-display">
                  Rigorous simulation for{" "}
                  <span
                    className="italic font-normal"
                    style={{ color: activeStarColor }}
                  >
                    ballistic and orbital
                  </span>{" "}
                  space launch models.
                </h1>
              </FollowText>

              <p className="text-[#94A3B8] text-base md:text-lg leading-relaxed max-w-xl">
                A high-fidelity multi-grid aerospace engineering laboratory.
                Inspect 3D vehicle assemblies, calculate atmospheric drag
                coefficients, run Monte Carlo dispersion matrices, and compile
                verified payload profiles.
              </p>
            </div>

            <div className="border-l-2 border-white/15 pl-4 space-y-1 py-1 bg-gradient-to-r from-white/[0.025] to-transparent">
              <p className="text-[#CBD5E1]/85 text-sm italic font-display">
                "The mathematical precision of high-atmosphere trajectory
                calculations defines the thin margins between successful
                deployment and catastrophic structural shear."
              </p>
              <p
                className="text-[10px] uppercase tracking-wider font-bold font-mono"
                style={{ color: activeStarColor }}
              >
                — GNC Lead Engineer, Flight Division
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-4 pt-2">
              <button
                type="button"
                onClick={() => handleLaunch("trajectory")}
                className="px-6 py-3.5 bg-[#F43F5E] hover:bg-[#fb5673] text-[#F8FAFC] font-semibold text-xs rounded-xl tracking-widest uppercase transition-all duration-300 shadow-[0_12px_30px_-8px_rgba(244,63,94,0.48)] flex items-center space-x-2 border border-rose-300/30 cursor-pointer hover:-translate-y-0.5 whitespace-nowrap shrink-0"
              >
                <Zap className="w-4 h-4 fill-current" />
                <span>Launch Workstation</span>
                <ArrowRight className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => handleLaunch("cfd")}
                className="button-satin px-6 py-3.5 text-xs font-semibold rounded-xl tracking-widest uppercase flex items-center space-x-2 cursor-pointer whitespace-nowrap shrink-0"
                style={{
                  color: activeStarColor,
                  borderColor: `${activeStarColor}35`,
                }}
              >
                <Sparkles className="w-4 h-4" />
                <span>Open 3D Engineering Lab</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Spatial Liquid Glass Cockpit Telemetry Card */}
          <div className="lg:col-span-5 scroll-mt-24" id="telemetry">
            <SpatialGlassCard variant="primary" tiltStrength={2.2}>
              <div className="border-b border-white/[0.08] bg-white/[0.02] px-4 py-3 flex items-center justify-between">
                <div className="flex items-center space-x-2">
                  <div
                    className="w-2 h-2 rounded-full"
                    style={{ backgroundColor: activeStarColor }}
                  />
                  <span className="text-[10px] text-[#F8FAFC] tracking-widest uppercase font-bold font-mono">
                    COCKPIT TELEMETRY STREAM
                  </span>
                </div>
                <div
                  className="text-[9px] font-mono uppercase"
                  style={{ color: activeStarColor }}
                >
                  RX CHANNEL: 02A
                </div>
              </div>

              <div className="p-5 space-y-5">
                {/* Telemetry Sweep Window */}
                <div className="h-16 liquid-glass-dark relative overflow-hidden flex items-center px-4">
                  <div
                    className="absolute inset-y-0 left-0 w-[2px] transition-all duration-150"
                    style={{
                      left: `${telemetry.velocity % 100}%`,
                      backgroundColor: activeStarColor,
                      boxShadow: `0 0 12px 1px ${activeStarColor}`,
                    }}
                  />
                  <svg
                    className="w-full h-8"
                    viewBox="0 0 100 20"
                    preserveAspectRatio="none"
                  >
                    <path
                      d="M0,10 Q10,18 20,4 T40,16 T60,6 T80,14 T100,8"
                      fill="none"
                      stroke={`${activeStarColor}30`}
                      strokeWidth="1.2"
                    />
                  </svg>
                  <div className="absolute top-2 right-3 flex flex-col text-right font-mono text-[9px] text-[#94A3B8]">
                    <span>GRID RADAR STATUS</span>
                    <span style={{ color: activeStarColor }}>
                      TRACKING_LOCK_A
                    </span>
                  </div>
                </div>

                {/* Telemetry Metric Grid */}
                <div className="grid grid-cols-2 gap-3.5 tabular-nums">
                  <div className="liquid-glass-dark p-3.5 flex flex-col justify-between">
                    <span className="text-[9px] text-[#94A3B8] uppercase tracking-widest font-semibold block mb-1">
                      ALTITUDE (MSL)
                    </span>
                    <div className="text-lg font-bold text-[#F8FAFC] font-mono">
                      {telemetry.altitude.toLocaleString()} m
                    </div>
                    <div
                      className="text-[9px] font-mono mt-1 flex justify-between"
                      style={{ color: activeStarColor }}
                    >
                      <span>T+184.2s</span>
                      <span>ASCENT</span>
                    </div>
                  </div>

                  <div className="liquid-glass-dark p-3.5 flex flex-col justify-between">
                    <span className="text-[9px] text-[#94A3B8] uppercase tracking-widest font-semibold block mb-1">
                      ORBITAL SPEED
                    </span>
                    <div
                      className="text-lg font-bold font-mono"
                      style={{ color: activeStarColor }}
                    >
                      {telemetry.velocity.toLocaleString()} m/s
                    </div>
                    <div
                      className="text-[9px] font-mono mt-1 flex justify-between"
                      style={{ color: `${activeStarColor}dd` }}
                    >
                      <span>MACH {(telemetry.velocity / 343).toFixed(2)}</span>
                      <span>ACCEL</span>
                    </div>
                  </div>

                  <div className="liquid-glass-dark p-3.5 flex flex-col justify-between">
                    <span className="text-[9px] text-[#94A3B8] uppercase tracking-widest font-semibold block mb-1">
                      FUEL VECTOR RATE
                    </span>
                    <div className="text-lg font-bold text-[#F8FAFC] font-mono">
                      {telemetry.fuelFlow} kg/s
                    </div>
                    <div className="text-[9px] text-[#F43F5E] font-mono mt-1 flex justify-between">
                      <span>15.4 MPa</span>
                      <span>STABLE</span>
                    </div>
                  </div>

                  <div className="liquid-glass-dark p-3.5 flex flex-col justify-between">
                    <span className="text-[9px] text-[#94A3B8] uppercase tracking-widest font-semibold block mb-1">
                      PITCH VECTOR
                    </span>
                    <div className="text-lg font-bold text-[#F8FAFC] font-mono">
                      {telemetry.pitchAngle}°
                    </div>
                    <div className="text-[9px] text-[#5EEAD4] font-mono mt-1 flex justify-between">
                      <span>{telemetry.sysStatus}</span>
                    </div>
                  </div>
                </div>

                {/* Interactive GNC Telemetry Console Terminal */}
                <div className="liquid-glass-dark overflow-hidden text-[10px] font-mono flex flex-col">
                  <div className="text-[9px] text-[#94A3B8] uppercase tracking-widest font-bold border-b border-white/[0.08] px-3 py-2 flex items-center justify-between bg-white/[0.02]">
                    <div className="flex items-center space-x-1.5">
                      <Terminal
                        className="w-3 h-3"
                        style={{ color: activeStarColor }}
                      />
                      <span>GNC INSTRUMENT CONSOLE</span>
                    </div>
                    <div className="flex items-center space-x-2">
                      <button
                        type="button"
                        onClick={() => setStreamPaused((p) => !p)}
                        className="px-1.5 py-0.5 rounded bg-white/5 hover:bg-white/10 text-[9px] text-[#F8FAFC] cursor-pointer whitespace-nowrap shrink-0"
                      >
                        {streamPaused ? "RESUME" : "PAUSE"}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setActiveLogs([
                            "SYS_CLEAR: Console buffer reset. Type 'help' for commands.",
                          ])
                        }
                        className="px-1.5 py-0.5 rounded bg-white/5 hover:bg-white/10 text-[9px] text-[#94A3B8] hover:text-[#F8FAFC] cursor-pointer whitespace-nowrap shrink-0"
                      >
                        CLEAR
                      </button>
                      <span
                        className={
                          streamPaused ? "text-amber-400" : "text-[#5EEAD4]"
                        }
                      >
                        {streamPaused ? "PAUSED" : "ONLINE"}
                      </span>
                    </div>
                  </div>
                  <div className="p-3 space-y-1 h-24 overflow-y-auto">
                    {activeLogs.map((log, index) => {
                      const colonIdx = log.indexOf(":");
                      const prefix =
                        colonIdx !== -1 ? log.slice(0, colonIdx + 1) : "LOG:";
                      const body =
                        colonIdx !== -1 ? log.slice(colonIdx + 1).trim() : log;
                      return (
                        <div
                          key={index}
                          className="flex justify-between gap-2 text-[10px] leading-normal"
                        >
                          <span className="text-[#94A3B8]/70 shrink-0">
                            {prefix}
                          </span>
                          <span className="text-[#F8FAFC] font-medium truncate text-right">
                            {body}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                  <form
                    onSubmit={handleTerminalCommand}
                    className="border-t border-white/[0.08] bg-black/40 px-3 py-1.5 flex items-center gap-2"
                  >
                    <span
                      className="font-bold select-none"
                      style={{ color: activeStarColor }}
                    >
                      OMEGA&gt;
                    </span>
                    <input
                      type="text"
                      value={terminalCmd}
                      onChange={(e) => setTerminalCmd(e.target.value)}
                      placeholder="help, status, open terminal, open cfd..."
                      aria-label="Landing telemetry console command"
                      className="flex-1 bg-transparent text-[10px] text-[#F8FAFC] placeholder:text-[#94A3B8]/40 focus:outline-none"
                    />
                    <button
                      type="submit"
                      className="text-[9px] px-2 py-0.5 rounded bg-white/10 hover:bg-white/20 text-[#F8FAFC] uppercase font-bold cursor-pointer whitespace-nowrap shrink-0"
                    >
                      RUN
                    </button>
                  </form>
                </div>

                {/* Direct Workstation Hotlinks */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => handleLaunch("trajectory")}
                    className="button-satin w-full py-2.5 px-3 text-[11px] font-semibold text-[#F8FAFC] rounded-xl flex items-center justify-center space-x-2 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <span>FLIGHT WORKSTATION</span>
                    <ExternalLink
                      className="w-3.5 h-3.5"
                      style={{ color: activeStarColor }}
                    />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleLaunch("telemetry-terminal")}
                    className="button-satin w-full py-2.5 px-3 text-[11px] font-semibold rounded-xl flex items-center justify-center space-x-2 cursor-pointer whitespace-nowrap shrink-0"
                    style={{ color: activeStarColor }}
                  >
                    <Terminal className="w-3.5 h-3.5" />
                    <span>TELEMETRY TERMINAL</span>
                  </button>
                </div>
              </div>
            </SpatialGlassCard>
          </div>
        </div>

        {/* 6 Interactive Sandbox Feature Cards in Spatial Liquid Glass */}
        <div
          id="capabilities"
          className="scroll-mt-24 space-y-6 border-t border-white/[0.08] pt-14"
        >
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div>
              <span className="text-[10px] font-mono tracking-widest text-[#7DD3FC] uppercase font-bold">
                SYSTEM MODULE SUITE
              </span>
              <FollowText as="div" strength={2.5}>
                <h2 className="text-2xl font-bold text-[#F8FAFC] font-display mt-1">
                  Interactive Sandbox Workstation Features
                </h2>
              </FollowText>
            </div>
            <button
              type="button"
              onClick={() => handleLaunch("trajectory")}
              className="text-xs font-mono text-[#7DD3FC] hover:text-[#F8FAFC] flex items-center space-x-1 cursor-pointer transition-colors"
            >
              <span>ENTER WORKSTATION</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {[
              {
                tab: "saved",
                title: "Saved Rocket Designs",
                desc: "Cloud-synchronized vehicle configurations vault. Manage, duplicate, export, and load saved sounding rockets and heavy boosters directly.",
                cta: "OPEN DESIGNS VAULT",
                accent: activeStarColor,
                icon: Rocket,
              },
              {
                tab: "cfd",
                title: "Recent CFD Studies",
                desc: "Multi-grid aerodynamic fluid pressure distributions, WebGL 3D CAD inspection, nosecone profiles, and Mach divergence drag calculations.",
                cta: "RUN CFD ANALYSIS",
                accent: "#F43F5E",
                icon: Wind,
              },
              {
                tab: "windtunnel",
                title: "Wind Tunnel Checks",
                desc: "Virtual wind tunnel flow chamber with Reynolds speed controls, fin angle sweeps, turbulence smoke streams, and recorded test logs.",
                cta: "INSPECT WIND TUNNEL",
                accent: "#7DD3FC",
                icon: Gauge,
              },
              {
                tab: "reports",
                title: "Flight Reports",
                desc: "Automated telemetry compilations, printable engineering summaries, trajectory plots, and downloadable CSV flight datasets.",
                cta: "VIEW FLIGHT REPORTS",
                accent: "#D4C4AE",
                icon: FileText,
              },
              {
                tab: "drive",
                title: "Google Drive Space",
                desc: "Direct Google Drive Workspace API integration for archiving, backup streaming, and loading aerospace simulation specifications.",
                cta: "OPEN DRIVE SPACE",
                accent: "#5EEAD4",
                icon: Cloud,
              },
              {
                tab: "account",
                title: "Account Controls",
                desc: "Researcher authentication credentials, unique UID security hash classification, workspace parameter resets, and session control.",
                cta: "MANAGE CONTROLS",
                accent: "#FBBF24",
                icon: Settings,
              },
            ].map((item) => {
              const IconComp = item.icon;
              return (
                <SpatialGlassCard
                  key={item.tab}
                  variant="secondary"
                  tiltStrength={2.8}
                  onClick={() => handleLaunch(item.tab)}
                  className="group p-6 cursor-pointer"
                >
                  <div className="flex flex-col justify-between h-full space-y-5">
                    <div className="space-y-3">
                      <div
                        className="w-10 h-10 rounded-xl flex items-center justify-center border transition-transform duration-300 group-hover:scale-105"
                        style={{
                          backgroundColor: `${item.accent}18`,
                          borderColor: `${item.accent}35`,
                          color: item.accent,
                        }}
                      >
                        <IconComp className="w-5 h-5" />
                      </div>
                      <h3 className="text-base font-bold text-[#F8FAFC] font-display uppercase tracking-wider">
                        {item.title}
                      </h3>
                      <p className="text-xs text-[#94A3B8] leading-relaxed">
                        {item.desc}
                      </p>
                    </div>
                    <div
                      className="pt-2 flex items-center justify-between text-[11px] font-mono group-hover:translate-x-1 transition-transform"
                      style={{ color: item.accent }}
                    >
                      <span>{item.cta}</span>
                      <ChevronRight className="w-4 h-4" />
                    </div>
                  </div>
                </SpatialGlassCard>
              );
            })}
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className="border-t border-white/[0.08] bg-[#06080D]/85 backdrop-blur-md py-7 text-center text-xs font-mono text-[#94A3B8]/70 mt-12 relative z-20">
        <div className="max-w-7xl mx-auto px-4 flex flex-col sm:flex-row items-center justify-between gap-4">
          <span>PROJECT OMEGA AEROSPACE v1.8</span>
          <span className="font-sans text-[11px] text-[#94A3B8]/50">
            Aerospace trajectory & aerodynamic telemetry simulation environment.
          </span>
          <button
            type="button"
            onClick={() => handleLaunch("telemetry-terminal")}
            className="text-xs hover:underline cursor-pointer whitespace-nowrap shrink-0"
            style={{ color: activeStarColor }}
          >
            Terminal Ingress
          </button>
        </div>
      </footer>
    </div>
  );
}
