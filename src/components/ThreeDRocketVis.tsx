/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from "react";
import { Info } from "lucide-react";
import { AerodynamicInputs, calculateCFD } from "../simulation/aerodynamics.ts";
import Omega3DViewport from "./Omega3DViewport.tsx";

interface ThreeDRocketVisProps {
  aeroInputs: AerodynamicInputs;
}

export default function ThreeDRocketVis({ aeroInputs }: ThreeDRocketVisProps) {
  const solver = calculateCFD(aeroInputs);

  return (
    <div className="space-y-3">
      <Omega3DViewport
        category="rocket"
        aeroInputs={aeroInputs}
        cfdStats={{
          cg: solver.cg,
          cp: solver.cp,
          staticMargin: solver.staticMargin,
          stabilityStatus: solver.stabilityStatus,
          dragForce: solver.dragForce,
        }}
        heightClass="h-[410px]"
        title="3D Aerodynamic & Structural CAD Viewport"
        subtitle="Real-time WebGL inspection with Perspective/Orthographic toggle, PBR/X-Ray/Thermal shaders, and CG/CP datum vectors."
      />

      <div className="liquid-glass-dark p-3.5 flex items-start gap-2.5">
        <Info className="w-4 h-4 text-accent-blue shrink-0 mt-0.5" />
        <p className="text-[11px] text-text-dim leading-relaxed font-sans">
          Select vehicle sub-assemblies directly on the 3D mesh or use the floating Liquid Glass toolbars to isolate sections, enable X-Ray internal tank inspection, or manipulate assembly pose. Live callouts track the{" "}
          <span className="text-amber-300 font-semibold">Center of Gravity</span> and{" "}
          <span className="text-sky-300 font-semibold">Center of Pressure</span> across the static stability margin.
        </p>
      </div>
    </div>
  );
}
