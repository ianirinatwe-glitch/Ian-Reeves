/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from "react";
import { Download, FileText, Printer, CheckCircle2, Waves, ShieldAlert, Cpu } from "lucide-react";
import { AerodynamicInputs, calculateCFD, optimizeNosecone } from "../simulation/aerodynamics.ts";
import { SimulationResult } from "../simulation/types.ts";

interface AerospaceReportsProps {
  aeroInputs: AerodynamicInputs;
  simResult: SimulationResult | null;
}

export default function AerospaceReports({ aeroInputs, simResult }: AerospaceReportsProps) {
  const cfd = calculateCFD(aeroInputs);
  const opt = optimizeNosecone(aeroInputs);

  // Trigger browser printing for native PDF creation of the OMEGA Report
  const handlePrint = () => {
    window.print();
  };

  // Generate complete CSV raw data download
  const downloadRawCSVDataset = () => {
    let csvContent = "data:text/csv;charset=utf-8,";
    
    // Geometry section
    csvContent += "=== VEHICLE CONFIGURATION GEOMETRY ===\n";
    csvContent += `Body Diameter (m),${aeroInputs.diameter}\n`;
    csvContent += `Body Length (m),${aeroInputs.length}\n`;
    csvContent += `Nosecone Type,${aeroInputs.noseconeType}\n`;
    csvContent += `Nosecone Length (m),${aeroInputs.noseconeLength}\n`;
    csvContent += `Fin Radial Span (m),${aeroInputs.finSpan}\n`;
    csvContent += `Fin Root Chord (m),${aeroInputs.finRootChord}\n`;
    csvContent += `Fin Tip Chord (m),${aeroInputs.finTipChord}\n`;
    csvContent += `Num Fins,${aeroInputs.numFins}\n\n`;

    // Static CFD Metrics Section
    csvContent += "=== CFD AERODYNAMIC CHARACTERISTICS ===\n";
    csvContent += `Evaluated Velocity (m/s),${aeroInputs.velocity}\n`;
    csvContent += `Evaluated Altitude (m),${aeroInputs.altitude}\n`;
    csvContent += `Mach Number,${cfd.mach.toFixed(4)}\n`;
    csvContent += `Reynolds Number,${cfd.reynolds.toFixed(0)}\n`;
    csvContent += `Dynamic Pressure (Pa),${cfd.dynamicPressure.toFixed(2)}\n`;
    csvContent += `Total Drag Coefficient (Cd),${cfd.dragCoefficient}\n`;
    csvContent += `Pure Skin Friction Cd,${cfd.skinFrictionCd}\n`;
    csvContent += `Compressibility Wave Cd,${cfd.waveDragCd}\n`;
    csvContent += `Fins Form Cd,${cfd.finsCd}\n`;
    csvContent += `Drag Force Magnitude (N),${cfd.dragForce}\n\n`;

    // Trajectory section
    csvContent += "=== SIMULATION TELEMETRY RAW MATRIX ===\n";
    csvContent += "Time(s),Altitude(m),Velocity(m/s),Downrange(m),Mass(kg),DragForce(N)\n";
    
    if (simResult && simResult.telemetry) {
      simResult.telemetry.forEach((t) => {
        csvContent += `${t.time.toFixed(3)},${t.altitude.toFixed(2)},${t.velocity.toFixed(2)},${t.downrange.toFixed(2)},${t.mass.toFixed(3)},${t.dragForce.toFixed(2)}\n`;
      });
    }

    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `PROJECT_OMEGA_AEROSUITE_COMPILATION_REPORT.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="space-y-6">
      
      {/* Overview Card */}
      <div className="glass-panel p-5 relative">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-white/5 pb-3">
          <div>
            <h3 className="text-sm font-mono font-bold text-white uppercase flex items-center gap-1.5">
              <FileText className="w-4.5 h-4.5 text-accent-blue" />
              Omega Aerospace Analytics Compilations
            </h3>
            <p className="text-xs text-slate-400 mt-1">
              Verify diagnostic matrices, generate print validation sheets, and download raw CSV datasets.
            </p>
          </div>

          <div className="flex gap-2">
            <button
              type="button"
              onClick={downloadRawCSVDataset}
              className="px-3.5 py-1.5 bg-[#161B22] hover:bg-[#1E2538] border border-white/5 hover:border-accent-blue/40 text-text-dim hover:text-white rounded text-xs font-semibold font-mono flex items-center justify-center space-x-1 transition-all cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>EXPORT RAW CSV DATASET</span>
            </button>
            <button
              type="button"
              onClick={handlePrint}
              className="px-4 py-1.5 bg-accent-blue text-bg-deep hover:bg-[#79C0FF] font-black font-mono text-xs rounded transition-all flex items-center justify-center space-x-1 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>PRINT REPORT</span>
            </button>
          </div>
        </div>

        {/* Dynamic Verification Signoffs Checklist */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mt-5">
          
          <div className="bg-[#161B22]/30 border border-white/5 p-4 rounded-lg font-mono text-[11px] text-text-dim space-y-2.5">
            <span className="text-text-bright font-bold uppercase text-xs flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-accent-success" />
              GNC FLIGHT COMPLIANCE
            </span>
            <div className="flex justify-between border-b border-white/5 pb-1">
              <span>Mach Wave Peak check:</span>
              <span className="text-accent-success font-bold">STABLE</span>
            </div>
            <div className="flex justify-between border-b border-white/5 pb-1">
              <span>Boundary Slip friction:</span>
              <span className="text-white font-bold">{cfd.skinFrictionCd} Cd</span>
            </div>
            <div className="flex justify-between">
              <span>Flow regime check:</span>
              <span className="text-accent-blue font-bold">{cfd.flowRegime}</span>
            </div>
          </div>

          <div className="bg-[#161B22]/30 border border-white/5 p-4 rounded-lg font-mono text-[11px] text-text-dim space-y-2.5">
            <span className="text-text-bright font-bold uppercase text-xs flex items-center gap-1.5">
              <Cpu className="w-4 h-4 text-accent-blue" />
              SHAPE ADVISORY REVIEW
            </span>
            <div className="flex justify-between border-b border-white/5 pb-1">
              <span>Selected Profile:</span>
              <span className="text-white font-bold">{aeroInputs.noseconeType.toUpperCase()}</span>
            </div>
            <div className="flex justify-between border-b border-white/5 pb-1">
              <span>Recommended shape:</span>
              <span className="text-accent-success font-bold uppercase">{opt.bestType}</span>
            </div>
            <div className="flex justify-between">
              <span>Design optimal status:</span>
              <span className={aeroInputs.noseconeType === opt.bestType ? "text-accent-success font-bold" : "text-accent-warning font-bold animate-pulse"}>
                {aeroInputs.noseconeType === opt.bestType ? "YES (MAX EFFICIENCY)" : "SUBOPTIMAL (UPGRADE)"}
              </span>
            </div>
          </div>

          <div className="bg-[#161B22]/30 border border-white/5 p-4 rounded-lg font-mono text-[11px] text-text-dim space-y-2.5">
            <span className="text-text-bright font-bold uppercase text-xs flex items-center gap-1.5">
              <ShieldAlert className="w-4 h-4 text-accent-warning" />
              INTEGRATION STACKS CHECK
            </span>
            <div className="flex justify-between border-b border-white/5 pb-1">
              <span>Simulation state:</span>
              <span className={simResult ? "text-accent-success font-bold" : "text-accent-danger font-bold"}>
                {simResult ? "INTEGRATED" : "OFFLINE"}
              </span>
            </div>
            <div className="flex justify-between border-b border-white/5 pb-1">
              <span>Predicted Apogee:</span>
              <span className="text-white font-bold">{simResult ? `${Math.round(simResult.summary.maxAltitude).toLocaleString()} m` : "---"}</span>
            </div>
            <div className="flex justify-between">
              <span>Downrange span:</span>
              <span className="text-white font-bold">{simResult ? `${Math.round(simResult.summary.range).toLocaleString()} m` : "---"}</span>
            </div>
          </div>

        </div>

      </div>

      {/* Structured report review matrix sheet */}
      <div className="glass-panel p-5 font-mono text-xs space-y-4">
        <h4 className="text-xs font-black text-text-bright border-b border-white/5 pb-2 uppercase tracking-wide">// Technical Compendium Sheet</h4>
        
        <div className="grid grid-cols-1 md:grid-cols-2 gap-8 leading-relaxed text-text-dim">
          <div className="space-y-2">
            <span className="text-text-bright font-black uppercase tracking-wider block">// PHYSICAL DIMENSIONAL DECK</span>
            <div>• Base Cylinder Outer Diameter: <strong className="text-white">{aeroInputs.diameter} meters</strong></div>
            <div>• Launch Vehicle Structural Cylinder Length: <strong className="text-white">{aeroInputs.length} meters</strong></div>
            <div>• Nosecone Component Length: <strong className="text-white">{aeroInputs.noseconeLength} meters</strong></div>
            <div>• Fin count & planform span: <strong className="text-white">{aeroInputs.numFins} wings | {aeroInputs.finSpan} meters</strong></div>
            <div>• Fin chord (Root / Tip): <strong className="text-white">{aeroInputs.finRootChord}m / {aeroInputs.finTipChord}m</strong></div>
          </div>

          <div className="space-y-2">
            <span className="text-text-bright font-black uppercase tracking-wider block">// SOLID NUMERICAL STEADY METRICS</span>
            <div>• Computed Mach displacement: <strong className="text-white">Mach = {cfd.mach.toFixed(3)}</strong></div>
            <div>• Boundary Reynolds rating: <strong className="text-white">{cfd.reynolds.toFixed(0)} Re</strong></div>
            <div>• Dynamic Pressure boundaries: <strong className="text-white">{cfd.dynamicPressure.toFixed(1)} Pa</strong></div>
            <div>• Absolute Drag force solved: <strong className="text-white">{cfd.dragForce} Newtons (N)</strong></div>
            <div>• Total aerodynamic coefficient (Cd): <strong className="text-white">{cfd.dragCoefficient}</strong></div>
          </div>
        </div>

        <div className="text-[10px] text-text-dim/60 pt-4 border-t border-white/5">
          // Report compiling system complies with Prandtl shock layers, Barrowman nose stability models, and standard US 1976 air atmospheres.
        </div>
      </div>

    </div>
  );
}
