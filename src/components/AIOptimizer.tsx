/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from "react";
import { Cpu, RotateCcw, Send, Play, ExternalLink } from "lucide-react";
import { RocketParameters, FlightSummary } from "../simulation/types";
import { auth } from "../lib/firebase";

interface AIOptimizerProps {
  params: RocketParameters;
  summary: FlightSummary;
}

interface GroundingSource {
  title: string;
  uri: string;
}

export const AIOptimizer: React.FC<AIOptimizerProps> = ({ params, summary }) => {
  const [customPrompt, setCustomPrompt] = useState<string>("");
  const [loading, setLoading] = useState<boolean>(false);
  const [recommendation, setRecommendation] = useState<string>("");
  const [groundingSources, setGroundingSources] = useState<GroundingSource[]>([]);
  const [errorMsg, setErrorMsg] = useState<string>("");

  const presets = [
    { label: "Maximize Apogee (altitude focus)", value: "Propose modifications to maximize apogee altitude. Provide estimate changes to propellant mass and nozzle parameters." },
    { label: "High-G Safety Taper (Limit Force < 10G)", value: "Suggest adjustments to dry mass, aerodynamic diameter, or thrust curve profile to limit peak acceleration below 10G (98.1 m/s²) while preserving maximum speed." },
    { label: "Transonic Mach Escape (> Mach 1.5)", value: "Analyze what adjustments to thrust, burn-time, and nose cone tapering (C_d) are needed to help the vehicle safely break Mach 1.5. Check aerodynamic stability risks." },
    { label: "Ballistic Range Spot Target (Range < 200m)", value: "In current wind, how do we modify the launch rail orientation angle to achieve a stable parabolic landing envelope with a total downrange landing footprint near 200m?" }
  ];

  const triggerOptimization = async (promptText = customPrompt) => {
    setLoading(true);
    setErrorMsg("");
    setRecommendation("");
    setGroundingSources([]);

    try {
      // When the server requires sign-in (REQUIRE_AUTH=true) it expects a Firebase ID token.
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      try {
        const token = await auth.currentUser?.getIdToken();
        if (token) headers.Authorization = `Bearer ${token}`;
      } catch {
        /* not signed in: the server decides whether that is allowed */
      }

      const response = await fetch("/api/optimize", {
        method: "POST",
        headers,
        body: JSON.stringify({
          params,
          summary,
          customPrompt: promptText.slice(0, 1000),
        }),
      });

      // Proxies and cold starts can return non-JSON bodies, so parse defensively.
      const data = await response.json().catch(() => ({} as { error?: string }));
      if (!response.ok) {
        throw new Error(data.error || `The optimizer is unavailable right now (HTTP ${response.status}).`);
      }

      setRecommendation(data.recommendation);
      if (Array.isArray(data.groundingSources)) {
        setGroundingSources(data.groundingSources);
      }
    } catch (err: any) {
      setErrorMsg(err.message || "Failure contacting Gemini AI optimizer.");
    } finally {
      setLoading(false);
    }
  };

  // Simple, bulletproof regex-filled Markdown parser to support bold, list formatting, headers, and code
  const formatMarkdown = (markdown: string) => {
    if (!markdown) return null;

    const sections = markdown.split("\n");

    return sections.map((line, idx) => {
      // Headers ###
      if (line.startsWith("###")) {
        return (
          <h4 key={idx} className="text-sm font-mono font-bold text-accent-blue mt-4 mb-2 uppercase border-b border-border-dim pb-1">
            {line.replace(/^###\s*/, "")}
          </h4>
        );
      }
      // Headers ##
      if (line.startsWith("##")) {
        return (
          <h3 key={idx} className="text-base font-mono font-bold text-text-bright mt-5 mb-2.5 uppercase border-b border-border-dim pb-1">
            {line.replace(/^##\s*/, "")}
          </h3>
        );
      }
      // List items * or -
      if (line.trim().startsWith("*") || line.trim().startsWith("-")) {
        const itemText = line.trim().replace(/^[\*\-] \s*/, "").replace(/^[\*\-]\s*/, "");
        return (
          <li key={idx} className="text-xs font-sans text-text-dim ml-4 list-disc mb-1.5 leading-relaxed">
            {parseInsideText(itemText)}
          </li>
        );
      }
      // Empty lines
      if (!line.trim()) {
        return <div key={idx} className="h-2" />;
      }
      // Standard line
      return (
        <p key={idx} className="text-xs font-sans text-text-dim leading-relaxed mb-2">
          {parseInsideText(line)}
        </p>
      );
    });
  };

  // Process bold elements (**bold**)
  const parseInsideText = (text: string) => {
    const boldRegex = /\*\*([^*]+)\*\*/g;
    const parts = [];
    let lastIndex = 0;
    let match;

    while ((match = boldRegex.exec(text)) !== null) {
      if (match.index > lastIndex) {
        parts.push(text.substring(lastIndex, match.index));
      }
      parts.push(
        <strong key={match.index} className="font-semibold text-accent-blue">
          {match[1]}
        </strong>
      );
      lastIndex = boldRegex.lastIndex;
    }

    if (lastIndex < text.length) {
      parts.push(text.substring(lastIndex));
    }

    return parts.length > 0 ? parts : text;
  };

  return (
    <div className="liquid-glass-primary p-5 relative" id="orbital-gnc-optimizer-panel">
      {/* Visual Accents */}
      <div className="absolute top-0 right-10 py-1 px-3 bg-accent-blue/10 border-x border-b border-white/10 rounded-b-lg font-mono text-[9px] text-accent-blue flex items-center space-x-1.5 uppercase tracking-widest">
        <Cpu className="w-3 h-3" />
        <span>OMEGA ANALYTICAL ENGINE</span>
      </div>

      <div className="mb-4">
        <h3 className="text-sm font-mono font-bold text-text-bright uppercase flex items-center mb-1">
          <Cpu className="w-4 h-4 text-accent-blue mr-2" />
          Numerical GNC Parameters Optimizer
        </h3>
        <p className="text-xs text-text-dim font-sans">
          Leverage server-side predictive models to optimize propulsion kinetics, flight stability, and aerodynamic design parameters.
        </p>
      </div>

      {/* Preset Objective Chips */}
      <div className="mb-4">
        <span className="text-[10px] font-mono font-bold uppercase text-text-dim/75 block mb-2">Select Optimization Presets</span>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {presets.map((p, idx) => (
            <button
              key={idx}
              type="button"
              disabled={loading}
              onClick={() => {
                setCustomPrompt(p.value);
                triggerOptimization(p.value);
              }}
              className="button-satin text-left text-[11px] font-mono p-2.5 rounded-xl text-text-dim hover:text-text-bright transition-all focus:outline-none flex justify-between items-center group disabled:opacity-50 cursor-pointer"
            >
              <span>{p.label}</span>
              <Play className="w-2.5 h-2.5 text-text-dim/40 group-hover:text-accent-blue transition-colors" />
            </button>
          ))}
        </div>
      </div>

      {/* Custom Goals prompt boundary */}
      <div className="mb-4" id="custom-optimization-prompt">
        <span className="text-[10px] font-mono font-bold uppercase text-text-dim/75 block mb-2">Custom Flight Objectives</span>
        <div className="flex gap-2">
          <textarea
            value={customPrompt}
            onChange={(e) => setCustomPrompt(e.target.value)}
            disabled={loading}
            placeholder="E.g., Suggest nozzle resizing ratios to achieve supersonic speed with structural payload safe envelopes..."
            className="glass-input w-full text-xs font-mono p-3 min-h-[60px] resize-none"
          />
          <button
            type="button"
            onClick={() => triggerOptimization()}
            disabled={loading || !customPrompt.trim()}
            className="button-satin-active px-4 rounded-xl transition-all font-mono font-bold text-xs flex flex-col items-center justify-center space-y-1 select-none focus:outline-none min-w-[70px] disabled:opacity-50 cursor-pointer"
          >
            <Send className="w-4 h-4" />
            <span>RUN</span>
          </button>
        </div>
      </div>

      {/* Console Output Screen */}
      <div className="liquid-glass-dark rounded-xl overflow-hidden flex flex-col min-h-[220px]">
        {/* Terminal Header */}
        <div className="bg-white/[0.03] px-3 py-2 border-b border-white/10 flex justify-between items-center text-[10px] font-mono">
          <div className="flex items-center space-x-2">
            <span className="w-2 h-2 rounded-full bg-accent-danger/85" />
            <span className="w-2 h-2 rounded-full bg-accent-warning/85" />
            <span className="w-2 h-2 rounded-full bg-accent-success/85" />
            <span className="text-text-dim font-bold pl-1">TERMINAL: predictor_gnc_v1.8.sh</span>
          </div>
          <button
            type="button"
            onClick={() => {
              setRecommendation("");
              setGroundingSources([]);
              setErrorMsg("");
            }}
            title="Reset Terminal Log"
            className="text-text-dim hover:text-text-bright transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" />
          </button>
        </div>

        {/* Terminal Body */}
        <div className="p-4 flex-1 text-xs font-mono flex flex-col justify-between overflow-y-auto max-h-[380px]">
          {loading ? (
            <div className="flex flex-col items-center justify-center py-10 space-y-3 m-auto">
              <div className="relative flex items-center justify-center">
                <div className="w-10 h-10 border-2 border-t-accent-blue border-r-transparent border-white/15 rounded-full animate-spin" />
                <Cpu className="w-4 h-4 text-accent-blue absolute" />
              </div>
              <p className="text-[10px] text-accent-blue font-bold uppercase tracking-widest">
                Predictive Optimization Matrix solving...
              </p>
              <p className="text-[9px] text-text-dim/80 text-center uppercase tracking-wide">
                Computing ISP balance, Euler thrust-vectors and Cd limits
              </p>
            </div>
          ) : errorMsg ? (
            <div className="border border-accent-danger/30 bg-accent-danger/5 p-4 rounded text-accent-danger space-y-2 m-auto max-w-md">
              <p className="font-bold text-xs flex items-center">
                ⚠ SOLVER STATE: SERVICE_KEY_MISSING OR OFFLINE
              </p>
              <p className="text-[11px] font-sans text-text-dim leading-normal">
                {errorMsg.includes("Secrets") ? (
                  <>
                    The predictive optimizer is currently offline because no service key is defined. To activate, navigate to <b>Settings &gt; Secrets</b> in your workspace container, declare <code>GEMINI_API_KEY</code>, and supply your key.
                  </>
                ) : (
                  errorMsg
                )}
              </p>
            </div>
          ) : recommendation ? (
            <div className="space-y-4 text-text-bright">
              <div className="space-y-1">{formatMarkdown(recommendation)}</div>
              {groundingSources.length > 0 && (
                <div className="pt-3 border-t border-white/10 space-y-1.5">
                  <span className="text-[10px] text-text-dim uppercase tracking-wider font-bold block">
                    Grounded Web References
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {groundingSources.map((src, idx) => (
                      <a
                        key={idx}
                        href={src.uri}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center space-x-1 text-[10px] text-accent-blue hover:underline bg-white/5 px-2 py-1 rounded border border-white/10"
                      >
                        <span className="truncate max-w-[220px]">{src.title}</span>
                        <ExternalLink className="w-2.5 h-2.5 shrink-0" />
                      </a>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center py-10 text-text-dim m-auto text-center space-y-1 font-mono">
              <Cpu className="w-7 h-7 text-text-dim/60 mb-2" />
              <p className="text-xs text-text-dim font-bold uppercase tracking-wider">Awaiting Flight Parameters Data</p>
              <p className="text-[10px] text-text-dim/65 max-w-sm font-sans">
                Run the simulation, then choose an optimization preset or type custom parameters constraints above to trigger predictive analysis.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
