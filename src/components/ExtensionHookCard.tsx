/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from "react";
import { LucideIcon } from "lucide-react";

interface ExtensionHookCardProps {
  id: string;
  name: string;
  status: "placeholder" | "operational";
  description: string;
  icon: LucideIcon;
}

export const ExtensionHookCard: React.FC<ExtensionHookCardProps> = ({
  id,
  name,
  status,
  description,
  icon: Icon,
}) => {
  return (
    <div
      id={`extension-${id}`}
      className={`relative p-4 rounded-xl flex flex-col justify-between space-y-3 transition-all duration-300 glass-card ${
        status === "operational"
          ? "border-accent-success/30 hover:border-accent-success/60 shadow-[0_0_10px_rgba(63,185,80,0.05)]"
          : "border-border-dim hover:border-accent-blue/40"
      }`}
    >
      <div className="flex justify-between items-start">
        <div
          className={`p-2 rounded-lg ${
            status === "operational" ? "bg-accent-success/10 text-accent-success" : "bg-[#0B0E14] text-text-dim"
          }`}
        >
          <Icon className="w-5 h-5" />
        </div>
        <span
          className={`text-[9px] font-mono font-medium px-2 py-0.5 rounded uppercase tracking-wider ${
            status === "operational"
              ? "bg-accent-success/10 text-accent-success border border-accent-success/20"
              : "bg-[#0B0E14] text-text-dim border border-border-dim/50"
          }`}
        >
          {status === "operational" ? "● Active" : "Future Integration"}
        </span>
      </div>

      <div className="space-y-1">
        <h4 className="text-xs font-mono font-bold text-text-bright">{name}</h4>
        <p className="text-[11px] font-sans text-text-dim leading-snug">
          {description}
        </p>
      </div>

      <div className="pt-2 border-t border-border-dim/60 flex items-center justify-between text-[10px] font-mono">
        <span className="text-text-dim/50">HOOK ID:</span>
        <span className="text-text-dim">{id.toUpperCase()}</span>
      </div>
    </div>
  );
};
