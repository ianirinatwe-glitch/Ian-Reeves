/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from "react";
import { SpatialGlassCard } from "./LiquidGlass";

interface NASA_HUD_CardProps {
  id: string;
  label: string;
  value: string | number;
  unit?: string;
  subtitle?: string;
  highlighted?: boolean;
}

export const NASA_HUD_Card: React.FC<NASA_HUD_CardProps> = ({
  id,
  label,
  value,
  unit = "",
  subtitle = "",
  highlighted = false,
}) => {
  return (
    <SpatialGlassCard
      id={id}
      variant={highlighted ? "primary" : "secondary"}
      tiltStrength={2.2}
      className={`p-4 rounded-xl transition-colors duration-300 ${
        highlighted
          ? "border-accent-blue/35 shadow-[0_10px_28px_rgba(125,211,252,0.12)]"
          : "border-white/10 hover:border-accent-blue/30"
      }`}
    >
      {/* Subtle specular top hairline */}
      <div
        className={`absolute top-0 inset-x-0 h-[1.5px] rounded-t ${
          highlighted
            ? "bg-gradient-to-r from-transparent via-accent-blue/80 to-transparent"
            : "bg-gradient-to-r from-transparent via-white/18 to-transparent"
        }`}
      />

      <div className="relative flex flex-col justify-between h-full space-y-1.5">
        <span className="text-[10px] tracking-[0.14em] uppercase font-mono font-semibold text-text-dim">
          {label}
        </span>
        <div className="flex items-baseline space-x-1.5 tabular-nums">
          <span
            className={`text-2xl font-satoshi tracking-tight font-black ${
              highlighted ? "text-accent-blue" : "text-text-bright"
            }`}
          >
            {value}
          </span>
          {unit && (
            <span className="text-xs font-space-mono font-bold text-text-dim uppercase">
              {unit}
            </span>
          )}
        </div>
        {subtitle && (
          <span className="text-[10px] font-space-mono text-text-dim/75 tracking-wide truncate">
            {subtitle}
          </span>
        )}
      </div>
    </SpatialGlassCard>
  );
};
