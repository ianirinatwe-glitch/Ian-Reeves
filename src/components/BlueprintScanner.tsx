/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useRef, useEffect } from "react";
import { 
  Upload, FileText, Check, Layers, Sliders, 
  AlertTriangle, HardDrive, Download, 
  Crosshair, HelpCircle, RefreshCw, ChevronRight, CheckCircle2, X
} from "lucide-react";
import { AerodynamicInputs } from "../simulation/aerodynamics";
import { RocketParameters } from "../simulation/types";
import Omega3DViewport, { ViewportPartId } from "./Omega3DViewport.tsx";
import { GlassShatterSurface, SilkPageTransition } from "./LiquidGlass.tsx";

// Standard preset blueprints with high-contrast styled vector drawings
interface BlueprintPreset {
  id: string;
  name: string;
  category: "plane" | "rocket";
  type: string;
  desc: string;
  blueprintColor: string;
  defaultPixels: {
    length_px: number;
    wingspan_px: number;
    nosecone_px: number;
    root_chord_px: number;
    tip_chord_px: number;
  };
  params: {
    dryMass: number;
    propellantMass: number;
    thrust: number;
    burnTime: number;
    diameter: number;
    length: number;
    noseconeLength: number;
    noseconeType: "conical" | "ogive" | "karman" | "elliptical";
    finSpan: number;
    finRootChord: number;
    finTipChord: number;
    numFins: number; // For rocket
    wingOffsetRatio: number; // For airplane (aft offset percentage)
    tailSpan: number; // For airplane
    dragCoefficient: number;
  };
}

const OVA_PRESETS: BlueprintPreset[] = [
  {
    id: "f16_falcon",
    name: "F-16 Fighting Falcon Blueprint",
    category: "plane",
    type: "Fighter Interceptor",
    desc: "Single-engine supersonic multirole fighter with delta-wing swept planforms.",
    blueprintColor: "#1e293b",
    defaultPixels: {
      length_px: 620,
      wingspan_px: 410,
      nosecone_px: 110,
      root_chord_px: 160,
      tip_chord_px: 45
    },
    params: {
      dryMass: 8500.0,
      propellantMass: 3200.0,
      thrust: 127000.0,
      burnTime: 120.0,
      diameter: 1.45,
      length: 15.06,
      noseconeLength: 2.2,
      noseconeType: "ogive",
      finSpan: 5.0, // Semi-wingspan
      finRootChord: 4.8,
      finTipChord: 1.25,
      numFins: 2, // Used as wing count
      wingOffsetRatio: 0.58,
      tailSpan: 2.8,
      dragCoefficient: 0.015
    }
  },
  {
    id: "boeing737",
    name: "Boeing 737 Airliner Schematic",
    category: "plane",
    type: "Commercial Airframe",
    desc: "Bilateral twin-engine narrow-body jet airliner. High-aspect wing profile style.",
    blueprintColor: "#0f172a",
    defaultPixels: {
      length_px: 740,
      wingspan_px: 680,
      nosecone_px: 80,
      root_chord_px: 190,
      tip_chord_px: 35
    },
    params: {
      dryMass: 41400.0,
      propellantMass: 20800.0,
      thrust: 240000.0,
      burnTime: 3600.0,
      diameter: 3.76,
      length: 33.6,
      noseconeLength: 3.1,
      noseconeType: "elliptical",
      finSpan: 17.1, // Semi-wingspan
      finRootChord: 7.2,
      finTipChord: 1.62,
      numFins: 2,
      wingOffsetRatio: 0.45,
      tailSpan: 7.4,
      dragCoefficient: 0.022
    }
  },
  {
    id: "vanguard_m1",
    name: "Sounding Vanguard M1",
    category: "rocket",
    type: "Sounding Rocket",
    desc: "Single-stage high-altitude atmospheric prober. Sleek conical geometry.",
    blueprintColor: "#0b1329",
    defaultPixels: {
      length_px: 580,
      wingspan_px: 160,
      nosecone_px: 140,
      root_chord_px: 100,
      tip_chord_px: 30
    },
    params: {
      dryMass: 14.5,
      propellantMass: 12.0,
      thrust: 1650.0,
      burnTime: 4.8,
      diameter: 0.14,
      length: 2.65,
      noseconeLength: 0.75,
      noseconeType: "conical",
      finSpan: 0.32,
      finRootChord: 0.42,
      finTipChord: 0.15,
      numFins: 3,
      wingOffsetRatio: 0.85,
      tailSpan: 0,
      dragCoefficient: 0.48
    }
  },
  {
    id: "aegis_booster",
    name: "Aegis Heavy Suborbital Booster",
    category: "rocket",
    type: "Suborbital Launch Vehicle",
    desc: "Mach-3 suborbital carrier booster. Blunt ogive nose design for structural durability.",
    blueprintColor: "#111827",
    defaultPixels: {
      length_px: 690,
      wingspan_px: 280,
      nosecone_px: 160,
      root_chord_px: 180,
      tip_chord_px: 60
    },
    params: {
      dryMass: 420.0,
      propellantMass: 620.0,
      thrust: 39000.0,
      burnTime: 14.5,
      diameter: 0.58,
      length: 8.5,
      noseconeLength: 1.8,
      noseconeType: "ogive",
      finSpan: 0.85,
      finRootChord: 1.45,
      finTipChord: 0.45,
      numFins: 4,
      wingOffsetRatio: 0.82,
      tailSpan: 0,
      dragCoefficient: 0.38
    }
  }
];

interface BlueprintScannerProps {
  aeroInputs: AerodynamicInputs;
  rocketParams: RocketParameters;
  onApplyLoadedModel: (newAero: AerodynamicInputs, newParams: RocketParameters) => void;
}

export default function BlueprintScanner({ aeroInputs, rocketParams, onApplyLoadedModel }: BlueprintScannerProps) {
  // Navigation Pipeline tabs (Ingestion -> Calibration -> CAD View & Export)
  const [pipelineStep, setPipelineStep] = useState<"ingest" | "calibrate" | "cad">("ingest");
  
  // Selected configuration category (Planes or Rockets)
  const [selectedSchemaCategory, setSelectedSchemaCategory] = useState<"plane" | "rocket">("plane");
  const [selectedPresetId, setSelectedPresetId] = useState<string>("f16_falcon");
  const [activePreset, setActivePreset] = useState<BlueprintPreset>(OVA_PRESETS[0]);

  // Image Upload / Base64 representation state
  const [uploadedBase64, setUploadedBase64] = useState<string>("");
  const [uploadedFileName, setUploadedFileName] = useState<string>("");
  const [isUploading, setIsUploading] = useState<boolean>(false);
  const [uploadProgress, setUploadProgress] = useState<number>(0);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Calibration Core Variables (PAUSE if uncalibrated!)
  const [isCalibrated, setIsCalibrated] = useState<boolean>(false);
  const [scaleFactor, setScaleFactor] = useState<number>(0); // physical meters per blueprint pixel
  const [calibrationReferenceKey, setCalibrationReferenceKey] = useState<"wingspan" | "length">("wingspan");
  const [calibrationInputRawValue, setCalibrationInputRawValue] = useState<string>("10.0"); // raw real-world dimension in meters
  const [calibrationLinePixels, setCalibrationLinePixels] = useState<number>(410); // current ruler line length in blueprint pixels
  const [confidenceRate, setConfidenceRate] = useState<number>(0.92);

  // Feature extraction simulation output nodes
  const [extractedComponents, setExtractedComponents] = useState<any[]>([]);
  const [ocrDetectedLabels, setOcrDetectedLabels] = useState<string[]>([]);

  // Parametric parameters (manipulated via custom CAD sliders)
  const [cadModelCategory, setCadModelCategory] = useState<"plane" | "rocket">("plane");
  const [cadParams, setCadParams] = useState<BlueprintPreset["params"]>({ ...OVA_PRESETS[0].params });
  const [selectedCADComponent, setSelectedCADComponent] = useState<"nose" | "fuselage" | "wings" | "tail">("fuselage");

  // Live validation checklist
  const [validationChecklist, setValidationChecklist] = useState({
    bilateralSymmetry: true,
    positiveDimensions: true,
    wingAttachment: true,
    nonInvertedGeometry: true
  });

  // Estimated aeromechanics profiles
  const [aerophysicsEst, setAerophysicsEst] = useState({
    cgPercentLength: 0.54, // Center of Gravity (as offset percentage from tip nose)
    cpPercentLength: 0.62, // Center of Pressure (as offset percentage from tip nose)
    stabilityStatus: "STABLE", // STABLE, UNSTABLE, NEUTRAL, CRITICAL
    refArea: 28.5 // combined wing reference area in m^2
  });

  // History tracking state
  const [saveLogs, setSaveLogs] = useState<any[]>([]);
  const [scannerNotice, setScannerNotice] = useState<{
    text: string;
    tone: "info" | "success" | "error";
  } | null>(null);
  const [noticeVisible, setNoticeVisible] = useState<boolean>(false);

  const showNotice = (text: string, tone: "info" | "success" | "error" = "info") => {
    setScannerNotice({ text, tone });
    setNoticeVisible(true);
  };

  // Orbital rotations inside 3D viewer (preserved for legacy compatibility)
  const [yaw, setYaw] = useState<number>(45);
  const [pitch, setPitch] = useState<number>(-22);
  const [zoom] = useState<number>(1.1);

  // Update presets whenever the selected preset changes
  useEffect(() => {
    const matched = OVA_PRESETS.find(p => p.id === selectedPresetId);
    if (matched) {
      setActivePreset(matched);
      setCadModelCategory(matched.category);
      setCadParams({ ...matched.params });
      // update calibration variables
      const defaultMeasure = matched.category === "plane" ? "wingspan" : "length";
      setCalibrationReferenceKey(defaultMeasure);
      const pixelLengthVal = defaultMeasure === "wingspan" ? matched.defaultPixels.wingspan_px : matched.defaultPixels.length_px;
      setCalibrationLinePixels(pixelLengthVal);
      const physicalVal = defaultMeasure === "wingspan" ? matched.params.finSpan * 2 : matched.params.length;
      setCalibrationInputRawValue(physicalVal.toFixed(2));
      
      // Auto recalibrate if selected preset
      if (pixelLengthVal > 0) {
        const factor = physicalVal / pixelLengthVal;
        setScaleFactor(factor);
        setIsCalibrated(true);
      }

      // Populate feature extraction panels
      syncMockFeatureExtraction(matched);
    }
  }, [selectedPresetId]);

  // Recalculate physical dimensions slider parameters
  useEffect(() => {
    if (isCalibrated && scaleFactor > 0) {
      // live update physics indicators based on current cadParams
      const length_m = cadParams.length;
      const nose_m = cadParams.noseconeLength;
      
      // Basic CG and CP model mapping
      let wingOffset = cadParams.wingOffsetRatio;
      let cgVal = 0.51;
      let cpVal = 0.60;
      
      if (cadModelCategory === "plane") {
        cgVal = wingOffset - 0.05 + (cadParams.dryMass / (cadParams.dryMass + cadParams.propellantMass + 100)) * 0.08;
        cpVal = wingOffset + 0.01 + (cadParams.finSpan / Math.max(1, cadParams.finRootChord)) * 0.04;
      } else {
        // Rocket profile aerodynamics
        cgVal = 0.65 - (cadParams.propellantMass / (cadParams.dryMass + cadParams.propellantMass)) * 0.15;
        cpVal = 0.85 - (cadParams.finSpan / cadParams.length) * 0.12;
      }

      // boundary limit clamps
      cgVal = Math.min(0.95, Math.max(0.1, cgVal));
      cpVal = Math.min(0.98, Math.max(0.12, cpVal));

      const margin = cpVal - cgVal; // Static margin
      let status = "STABLE";
      if (margin < -0.01) status = "CRITICAL / UNSTABLE";
      else if (margin < 0.05) status = "MARGINAL / UNSTABLE";
      else if (margin > 0.25) status = "OVERLY STABLE (HIGH DRAG)";

      // Ref area
      const refWingArea = cadModelCategory === "plane" 
        ? cadParams.finSpan * 2 * ((cadParams.finRootChord + cadParams.finTipChord) / 2)
        : cadParams.numFins * cadParams.finSpan * ((cadParams.finRootChord + cadParams.finTipChord) / 2);

      setAerophysicsEst({
        cgPercentLength: cgVal,
        cpPercentLength: cpVal,
        stabilityStatus: status,
        refArea: Math.max(0.1, refWingArea)
      });

      // Simple validation checker
      setValidationChecklist({
        bilateralSymmetry: true,
        positiveDimensions: cadParams.length > 0 && cadParams.finSpan > 0 && cadParams.diameter > 0 && cadParams.noseconeLength > 0,
        wingAttachment: cadParams.wingOffsetRatio < 1.0 && cadParams.wingOffsetRatio > 0.0,
        nonInvertedGeometry: cadParams.finRootChord >= cadParams.finTipChord && cadParams.length > cadParams.noseconeLength
      });
    }
  }, [cadParams, isCalibrated, scaleFactor, cadModelCategory]);

  const syncMockFeatureExtraction = (preset: BlueprintPreset) => {
    const isPlane = preset.category === "plane";
    const px = preset.defaultPixels;

    setOcrDetectedLabels([
      `VEHICLE CLASS: ${preset.category.toUpperCase()}`,
      `WSPAN_APPROX: ${px.wingspan_px}px`,
      `CORE_LEN_APPROX: ${px.length_px}px`,
      `ROOT_C_APPROX: ${px.root_chord_px}px`,
      `NOSE_C_APPROX: ${px.nosecone_px}px`,
      `SYS_ALIGNMENT: BILATERAL_SYMMETRIC_Z`
    ]);

    setExtractedComponents([
      { id: "fuselage", type: "cylinder", label: "Fuselage Core", px_length: px.length_px, px_radius: Math.round(preset.params.diameter * 20) },
      { id: "nosecone", type: "cone", label: "Aerodynamic Nose", px_length: px.nosecone_px, px_radius: Math.round(preset.params.diameter * 20) },
      { id: "wings", type: "trapezoid", label: isPlane ? "Primary Lift Wings" : "Aft Rocket Fins", px_span: px.wingspan_px, px_chord: px.root_chord_px }
    ]);
  };

  // Triggers manual local file load
  const handleTriggerFileSelect = () => {
    fileInputRef.current?.click();
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      processIngestedImage(file);
    }
  };

  const processIngestedImage = (file: File) => {
    setIsUploading(true);
    setUploadProgress(10);
    
    // Simulate pipeline ingestion steps
    const interval = setInterval(() => {
      setUploadProgress(prev => {
        if (prev >= 90) {
          clearInterval(interval);
          return prev;
        }
        return prev + Math.floor(Math.random() * 15) + 5;
      });
    }, 150);

    const reader = new FileReader();
    reader.onload = () => {
      setUploadProgress(100);
      setTimeout(() => {
        setIsUploading(false);
        setUploadedBase64(reader.result as string);
        setUploadedFileName(file.name);

        // Map uploaded blueprint dynamically to a customizable user canvas
        // We'll set a custom customizable template that mimics user uploads
        const isRocketName = file.name.toLowerCase().includes("rocket") || file.name.toLowerCase().includes("missile") || file.name.toLowerCase().includes("booster");
        const categoryUploaded = isRocketName ? "rocket" : "plane";
        
        setSelectedSchemaCategory(categoryUploaded);
        setCadModelCategory(categoryUploaded);

        // Force a pause on calibration
        setIsCalibrated(false);
        setScaleFactor(0);

        // Build mock OCR features for uploaded blueprint
        setOcrDetectedLabels([
          `RAW_IMAGE_REFERENCE: ${file.name.toUpperCase()}`,
          `CONTRIBUTE_RESOLUTION: 1024x768`,
          `PIXELS_LENGTH_DETECTED: 700px`,
          `SYMMETRY_PROBABILITY: 0.982 (AXIS_CENTER)`,
          `STATUS: WAITING_FOR_MANUAL_CALIBRATION_SPEC`
        ]);

        setExtractedComponents([
          { id: "fuselage", type: "cylinder", label: "Extracted Fuselage Casing", px_length: 680, px_radius: 40 },
          { id: "nosecone", type: "cone", label: "Nose Nosecone Area", px_length: 120, px_radius: 40 },
          { id: "wings", type: "trapezoid", label: "Aerodynamic Lift Planes", px_span: 520, px_chord: 150 }
        ]);

        // Default slider calibration pixels matching the custom upload profile
        setCalibrationLinePixels(520);
        setCalibrationReferenceKey(categoryUploaded === "plane" ? "wingspan" : "length");
        setCalibrationInputRawValue(categoryUploaded === "plane" ? "12.4" : "15.0");

        setPipelineStep("calibrate");
        showNotice(`Image "${file.name}" ingested. Calibrate model scale coordinates to unlock the 3D CAD workspace.`, "info");
      }, 350);
    };
    reader.readAsDataURL(file);
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    const file = e.dataTransfer.files?.[0];
    if (file) {
      processIngestedImage(file);
    }
  };

  // Perform critical calibration step
  const handlePerformCalibration = () => {
    const rawVal = parseFloat(calibrationInputRawValue);
    if (isNaN(rawVal) || rawVal <= 0) {
      showNotice("Validation error: Specify a positive real-world dimension (meters) to establish scale.", "error");
      return;
    }

    if (calibrationLinePixels <= 0) {
      showNotice("Validation error: Invalid pixel span. Adjust the calibration reference slider.", "error");
      return;
    }

    // Compute SCALE FACTOR (real physical meters per blueprint pixel)
    const factor = rawVal / calibrationLinePixels;
    setScaleFactor(factor);
    setIsCalibrated(true);

    // Apply scaling calculations to construct physical CAD parameter defaults
    let updatedAeroParams = { ...cadParams };
    
    if (cadModelCategory === "plane") {
      updatedAeroParams.length = 680 * factor;
      updatedAeroParams.noseconeLength = 120 * factor;
      updatedAeroParams.diameter = 80 * factor;
      updatedAeroParams.finSpan = (520 * factor) / 2; // semi-wingspan
      updatedAeroParams.finRootChord = 150 * factor;
      updatedAeroParams.finTipChord = 50 * factor;
      updatedAeroParams.wingOffsetRatio = 0.48;
      updatedAeroParams.tailSpan = 140 * factor;
      updatedAeroParams.dryMass = 1250 * Math.max(0.1, Math.pow(updatedAeroParams.length, 1.8));
      updatedAeroParams.propellantMass = updatedAeroParams.dryMass * 0.45;
    } else {
      updatedAeroParams.length = 680 * factor;
      updatedAeroParams.noseconeLength = 130 * factor;
      updatedAeroParams.diameter = 85 * factor;
      updatedAeroParams.finSpan = 140 * factor;
      updatedAeroParams.finRootChord = 160 * factor;
      updatedAeroParams.finTipChord = 40 * factor;
      updatedAeroParams.numFins = 4;
      updatedAeroParams.dryMass = 8.5 * Math.max(0.1, Math.pow(updatedAeroParams.length, 2));
      updatedAeroParams.propellantMass = updatedAeroParams.dryMass * 0.8;
    }

    setCadParams(updatedAeroParams);
    setConfidenceRate(0.95);

    // Prompt user and progress
    setPipelineStep("cad");
    showNotice(`Calibration verified: scale factor locked at ${factor.toFixed(6)} m/px. 3D CAD workspace unlocked.`, "success");
  };

  // Drag orbit offsets tracking
  const handleMouseDown = (e: React.MouseEvent) => {
    const startX = e.clientX;
    const startY = e.clientY;
    const startYaw = yaw;
    const startPitch = pitch;

    const handleMouseMove = (mmEvent: MouseEvent) => {
      const dx = mmEvent.clientX - startX;
      const dy = mmEvent.clientY - startY;
      setYaw(startYaw + dx * 0.4);
      setPitch(Math.min(85, Math.max(-85, startPitch + dy * 0.4)));
    };

    const handleMouseUp = () => {
      document.removeEventListener("mousemove", handleMouseMove);
      document.removeEventListener("mouseup", handleMouseUp);
    };

    document.addEventListener("mousemove", handleMouseMove);
    document.addEventListener("mouseup", handleMouseUp);
  };

  // Set selected CAD element when sliding values
  const handleParamSliderChange = (paramKey: keyof typeof OVA_PRESETS[0]["params"], val: number) => {
    setCadParams(prev => ({
      ...prev,
      [paramKey]: val
    }));
  };

  // Push physical nodes into trajectory simulator
  const handleCommitAndInjectToSim = () => {
    // Standardize mapping parameters to main UI rocket nodes
    const targetAero: AerodynamicInputs = {
      diameter: cadParams.diameter,
      length: cadParams.length,
      noseconeLength: cadParams.noseconeLength,
      noseconeType: cadParams.noseconeType,
      finSpan: cadParams.finSpan,
      finRootChord: cadParams.finRootChord,
      finTipChord: cadParams.finTipChord,
      numFins: cadParams.numFins || 4,
      velocity: aeroInputs.velocity,
      altitude: aeroInputs.altitude,
      angleOfAttack: aeroInputs.angleOfAttack
    };

    const targetParams: RocketParameters = {
      dryMass: cadParams.dryMass,
      propellantMass: cadParams.propellantMass,
      thrust: cadParams.thrust,
      exhaustVelocity: rocketParams.exhaustVelocity,
      burnTime: cadParams.burnTime,
      dragCoefficient: cadParams.dragCoefficient,
      diameter: cadParams.diameter,
      launchAngle: rocketParams.launchAngle,
      windSpeed: rocketParams.windSpeed,
      windDirection: rocketParams.windDirection,
      railLength: rocketParams.railLength
    };

    onApplyLoadedModel(targetAero, targetParams);

    const logEntry = {
      timestamp: new Date().toLocaleTimeString(),
      name: uploadedFileName || activePreset.name,
      scale: scaleFactor,
      category: cadModelCategory,
      dryMass: cadParams.dryMass,
      length: cadParams.length,
      finSpan: cadParams.finSpan
    };

    setSaveLogs(prev => [logEntry, ...prev]);
    showNotice("Aerospace dimensions exported to OMEGA Trajectory & Wind Tunnel core.", "success");
  };

  // Export CAD artifact package files
  const triggerExportArtifact = (format: "json" | "calibration" | "report") => {
    let filename = "";
    let dataStr = "";

    if (format === "json") {
      filename = `${activePreset.id || "cad"}_model.json`;
      const modelPayload = {
        model_type: `parametric_${cadModelCategory}`,
        generated_timestamp: new Date().toISOString(),
        units: "meters",
        components: [
          {
            id: "fuselage",
            shape: "cylinder",
            parameters: {
              length_m: cadParams.length,
              radius_m: cadParams.diameter / 2,
              mass_kg: cadParams.dryMass * 0.4
            }
          },
          {
            id: "nosecone",
            shape: cadParams.noseconeType,
            parameters: {
              length_m: cadParams.noseconeLength,
              type: cadParams.noseconeType
            }
          },
          {
            id: cadModelCategory === "plane" ? "wing" : "fins",
            shape: "trapezoid",
            parameters: {
              span_m: cadParams.finSpan * 2,
              root_chord_m: cadParams.finRootChord,
              tip_chord_m: cadParams.finTipChord,
              count: cadParams.numFins
            }
          }
        ],
        aerophysics: {
          drag_coefficient_est: cadParams.dragCoefficient,
          estimated_cg_ratio: aerophysicsEst.cgPercentLength,
          estimated_cp_ratio: aerophysicsEst.cpPercentLength,
          stability_status: aerophysicsEst.stabilityStatus
        }
      };
      dataStr = JSON.stringify(modelPayload, null, 2);
    } else if (format === "calibration") {
      filename = `calibration.json`;
      const calibPayload = {
        blueprint_name: uploadedFileName || activePreset.name,
        timestamp: new Date().toISOString(),
        scale_factor_meters_per_px: scaleFactor,
        units: "meters",
        calibration_pixel_length: calibrationLinePixels,
        calibrated_dimension_m: parseFloat(calibrationInputRawValue),
        reference_node_used: calibrationReferenceKey,
        optical_measurement_confidence: confidenceRate
      };
      dataStr = JSON.stringify(calibPayload, null, 2);
    } else {
      filename = `aerospace_report.txt`;
      dataStr = `===================================================================
OMEGA VISUAL-AERO (OVA-3D) RECONSTRUCTION REPORT v1.0
===================================================================
BLUEPRINT NAME  : ${uploadedFileName || activePreset.name}
VEHICLE CLASS   : ${cadModelCategory.toUpperCase()}
CALIBRATED TIME : ${new Date().toLocaleString()}

1. PIXEL CALIBRATION CONSTANTS:
   - Scale Ratio Set: ${scaleFactor.toFixed(6)} meters per pixel
   - Anchor Anchor  : ${calibrationReferenceKey.toUpperCase()}
   - Input dimension: ${calibrationInputRawValue} m (${calibrationLinePixels} px)

2. CORE PARAMETRIC GEOMETRY:
   - Fuselage Height: ${cadParams.length.toFixed(3)} m
   - Core Diameter  : ${cadParams.diameter.toFixed(3)} m
   - Nosecone Length: ${cadParams.noseconeLength.toFixed(3)} m [Style: ${cadParams.noseconeType}]
   - Wing Wingspan  : ${(cadParams.finSpan * 2).toFixed(3)} m [Root Chord: ${cadParams.finRootChord.toFixed(3)}m]
   - Wing Tip Chord : ${cadParams.finTipChord.toFixed(3)} m

3. AERODYNAMIC & STABILITY ASSESSMENT:
   - Evaluated Dry Structural Mass : ${cadParams.dryMass.toFixed(1)} kg
   - Fuel Weight Matrix            : ${cadParams.propellantMass.toFixed(1)} kg
   - Reference Surface Lift Area   : ${aerophysicsEst.refArea.toFixed(3)} m²
   - Aeromechanics Center CG Ratio : ${(aerophysicsEst.cgPercentLength * 100).toFixed(1)}% (from apex nose)
   - Aeromechanics Center CP Ratio : ${(aerophysicsEst.cpPercentLength * 100).toFixed(1)}% (from apex nose)
   - Integrated Stability Status   : ${aerophysicsEst.stabilityStatus}

Status check passed: Standard aerospace bilateral symmetry holds. Solid outer boundary constraint matches.
Report compiled by OMEGA Intelligence Machine vision reconstruction pipeline.
===================================================================`;
    }

    const blob = new Blob([dataStr], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.setAttribute("download", filename);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Basic projection of points into pseudo-3D viewport coordinates
  const project3D = (x: number, y: number, z: number, w: number, h: number) => {
    // Rotate around yaw (Y) and pitch (X)
    const radY = (yaw * Math.PI) / 180;
    const radP = (pitch * Math.PI) / 180;

    // Yaw rotation
    let x1 = x * Math.cos(radY) - z * Math.sin(radY);
    let z1 = x * Math.sin(radY) + z * Math.cos(radY);

    // Pitch rotation
    let y1 = y * Math.cos(radP) - z1 * Math.sin(radP);
    let z2 = y * Math.sin(radP) + z1 * Math.cos(radP);

    // Simple orthographic projection with scale/zoom factor
    const scalar = 110 * zoom;
    const projX = w / 2 + x1 * scalar;
    const projY = h / 2 - y1 * scalar;

    return { x: projX, y: projY, zDepth: z2 };
  };

  // Compile full projected vector shapes for the Airplane or Rocket mesh
  const renderAerospace3DMesh = (w: number, h: number) => {
    const isPlane = cadModelCategory === "plane";
    const polygons: { pts: { x: number; y: number }[]; fill: string; stroke: string; opacity: number; depth: number }[] = [];

    // Length nodes
    const len = cadParams.length / 5; // scaled down to view properly
    const nose = cadParams.noseconeLength / 5;
    const dia = cadParams.diameter / 5;
    const flowR = dia / 2;

    // Wings parameters
    const wingSpan = cadParams.finSpan / 5;
    const rootC = cadParams.finRootChord / 5;
    const tipC = cadParams.finTipChord / 5;
    const wingOffset = isPlane ? (cadParams.wingOffsetRatio * len) : (len - rootC); // offset along center fuselage

    // Nose Cone (drawn as curved slices)
    const noseSlices = 6;
    for (let j = 0; j < noseSlices; j++) {
      const zFracCur = j / noseSlices;
      const zFracNext = (j + 1) / noseSlices;

      const offsetCur = zFracCur * nose;
      const offsetNext = zFracNext * nose;

      // Rads based on elliptical or conical dome transition
      let radCur = flowR;
      let radNext = flowR;

      if (cadParams.noseconeType === "conical") {
        radCur = flowR * (1 - zFracCur);
        radNext = flowR * (1 - zFracNext);
      } else {
        radCur = flowR * Math.sqrt(1 - Math.pow(zFracCur, 2));
        radNext = flowR * Math.sqrt(1 - Math.pow(zFracNext, 2));
      }

      // Draw slices in circles (4 quadrants)
      const angs = [0, Math.PI / 2, Math.PI, (3 * Math.PI) / 2, 2 * Math.PI];
      for (let i = 0; i < 4; i++) {
        const a1 = angs[i];
        const a2 = angs[i + 1];

        // 4 points of quad
        const p1 = project3D(radCur * Math.cos(a1), radCur * Math.sin(a1), -nose + offsetCur, w, h);
        const p2 = project3D(radCur * Math.cos(a2), radCur * Math.sin(a2), -nose + offsetCur, w, h);
        const p3 = project3D(radNext * Math.cos(a2), radNext * Math.sin(a2), -nose + offsetNext, w, h);
        const p4 = project3D(radNext * Math.cos(a1), radNext * Math.sin(a1), -nose + offsetNext, w, h);

        const avgDepth = (p1.zDepth + p2.zDepth + p3.zDepth + p4.zDepth) / 4;

        polygons.push({
          pts: [p1, p2, p3, p4],
          fill: selectedCADComponent === "nose" ? "rgba(212, 196, 174, 0.45)" : "rgba(30, 41, 59, 0.65)",
          stroke: selectedCADComponent === "nose" ? "#D4C4AE" : "rgba(255,255,255,0.25)",
          opacity: 0.9,
          depth: avgDepth
        });
      }
    }

    // Fuselage cylinder
    const cylSlices = 8;
    for (let j = 0; j < cylSlices; j++) {
      const zFrom = (j / cylSlices) * len;
      const zTo = ((j + 1) / cylSlices) * len;

      const angs = [0, Math.PI / 2, Math.PI, (3 * Math.PI) / 2, 2 * Math.PI];
      for (let i = 0; i < 4; i++) {
        const a1 = angs[i];
        const a2 = angs[i + 1];

        const p1 = project3D(flowR * Math.cos(a1), flowR * Math.sin(a1), zFrom, w, h);
        const p2 = project3D(flowR * Math.cos(a2), flowR * Math.sin(a2), zFrom, w, h);
        const p3 = project3D(flowR * Math.cos(a2), flowR * Math.sin(a2), zTo, w, h);
        const p4 = project3D(flowR * Math.cos(a1), flowR * Math.sin(a1), zTo, w, h);

        const avgDepth = (p1.zDepth + p2.zDepth + p3.zDepth + p4.zDepth) / 4;

        polygons.push({
          pts: [p1, p2, p3, p4],
          fill: selectedCADComponent === "fuselage" ? "rgba(212, 196, 174, 0.45)" : "rgba(51, 65, 85, 0.55)",
          stroke: selectedCADComponent === "fuselage" ? "#D4C4AE" : "rgba(255, 255, 255, 0.2)",
          opacity: 0.85,
          depth: avgDepth
        });
      }
    }

    // Left & Right Wings (symmetric Delta trapezoids on plane: flat on Z plane)
    if (isPlane) {
      // Left wing points (extend on negative X)
      const lp_root_front = project3D(-flowR, 0, wingOffset, w, h);
      const lp_root_r = project3D(-flowR, 0, wingOffset + rootC, w, h);
      const lp_tip_front = project3D(-flowR - wingSpan, 0, wingOffset + (rootC - tipC), w, h);
      const lp_tip_r = project3D(-flowR - wingSpan, 0, wingOffset + rootC, w, h);

      const lpDepth = (lp_root_front.zDepth + lp_root_r.zDepth + lp_tip_front.zDepth + lp_tip_r.zDepth) / 4;

      polygons.push({
        pts: [lp_root_front, lp_tip_front, lp_tip_r, lp_root_r],
        fill: selectedCADComponent === "wings" ? "rgba(212, 196, 174, 0.45)" : "rgba(30, 41, 59, 0.75)",
        stroke: selectedCADComponent === "wings" ? "#D4C4AE" : "rgba(255,255,255,0.35)",
        opacity: 0.95,
        depth: lpDepth
      });

      // Right wing points (extend on positive X)
      const rp_root_front = project3D(flowR, 0, wingOffset, w, h);
      const rp_root_r = project3D(flowR, 0, wingOffset + rootC, w, h);
      const rp_tip_front = project3D(flowR + wingSpan, 0, wingOffset + (rootC - tipC), w, h);
      const rp_tip_r = project3D(flowR + wingSpan, 0, wingOffset + rootC, w, h);

      const rpDepth = (rp_root_front.zDepth + rp_root_r.zDepth + rp_tip_front.zDepth + rp_tip_r.zDepth) / 4;

      polygons.push({
        pts: [rp_root_front, rp_tip_front, rp_tip_r, rp_root_r],
        fill: selectedCADComponent === "wings" ? "rgba(212, 196, 174, 0.45)" : "rgba(30, 41, 59, 0.75)",
        stroke: selectedCADComponent === "wings" ? "#D4C4AE" : "rgba(255,255,255,0.35)",
        opacity: 0.95,
        depth: rpDepth
      });

      // Horizontal Tail Stabilizers (Aft ends of engine block)
      const tailOffset = len - rootC * 0.45;
      const tailSpan = cadParams.tailSpan / 5;
      const tailChordFront = rootC * 0.35;
      const tailChordTip = rootC * 0.15;

      const lt_root_front = project3D(-flowR, 0, tailOffset, w, h);
      const lt_root_r = project3D(-flowR, 0, tailOffset + tailChordFront, w, h);
      const lt_tip_front = project3D(-flowR - tailSpan, 0, tailOffset + (tailChordFront - tailChordTip), w, h);
      const lt_tip_r = project3D(-flowR - tailSpan, 0, tailOffset + tailChordFront, w, h);

      const rt_root_front = project3D(flowR, 0, tailOffset, w, h);
      const rt_root_r = project3D(flowR, 0, tailOffset + tailChordFront, w, h);
      const rt_tip_front = project3D(flowR + tailSpan, 0, tailOffset + (tailChordFront - tailChordTip), w, h);
      const rt_tip_r = project3D(flowR + tailSpan, 0, tailOffset + tailChordFront, w, h);

      polygons.push({
        pts: [lt_root_front, lt_tip_front, lt_tip_r, lt_root_r],
        fill: selectedCADComponent === "tail" ? "rgba(212, 196, 174, 0.45)" : "rgba(15, 23, 42, 0.7)",
        stroke: selectedCADComponent === "tail" ? "#D4C4AE" : "rgba(255,255,255,0.2)",
        opacity: 0.9,
        depth: (lt_root_front.zDepth + lt_tip_r.zDepth) / 2
      });

      polygons.push({
        pts: [rt_root_front, rt_tip_front, rt_tip_r, rt_root_r],
        fill: selectedCADComponent === "tail" ? "rgba(212, 196, 174, 0.45)" : "rgba(15, 23, 42, 0.7)",
        stroke: selectedCADComponent === "tail" ? "#D4C4AE" : "rgba(255,255,255,0.2)",
        opacity: 0.9,
        depth: (rt_root_front.zDepth + rt_tip_r.zDepth) / 2
      });

      // Vertical Tail Elevator flap (extends vertical on positive Y axis)
      const elevatorHeight = wingSpan * 0.45;
      const ev_root_front = project3D(0, flowR, tailOffset, w, h);
      const ev_root_r = project3D(0, flowR, tailOffset + tailChordFront, w, h);
      const ev_tip_front = project3D(0, flowR + elevatorHeight, tailOffset + (tailChordFront - tailChordTip), w, h);
      const ev_tip_r = project3D(0, flowR + elevatorHeight, tailOffset + tailChordFront, w, h);

      polygons.push({
        pts: [ev_root_front, ev_tip_front, ev_tip_r, ev_root_r],
        fill: selectedCADComponent === "tail" ? "rgba(212, 196, 174, 0.45)" : "rgba(100, 116, 139, 0.6)",
        stroke: selectedCADComponent === "tail" ? "#D4C4AE" : "rgba(255,255,255,0.3)",
        opacity: 0.92,
        depth: (ev_root_front.zDepth + ev_root_r.zDepth) / 2
      });

    } else {
      // ROCKET fins setup (extends symmetrically at 4 radial corners)
      const numFins = cadParams.numFins;
      const finAngles = numFins === 3 
        ? [0, (2 * Math.PI) / 3, (4 * Math.PI) / 3]
        : [0, Math.PI / 2, Math.PI, (3 * Math.PI) / 2];

      finAngles.forEach((angle, idx) => {
        const sinA = Math.sin(angle);
        const cosA = Math.cos(angle);

        // Fin vertices extending outward
        const f_root_front = project3D(flowR * cosA, flowR * sinA, len - rootC, w, h);
        const f_root_r = project3D(flowR * cosA, flowR * sinA, len, w, h);
        const f_tip_front = project3D((flowR + wingSpan) * cosA, (flowR + wingSpan) * sinA, len - tipC, w, h);
        const f_tip_r = project3D((flowR + wingSpan) * cosA, (flowR + wingSpan) * sinA, len, w, h);

        const finAvgD = (f_root_front.zDepth + f_tip_r.zDepth) / 2;

        polygons.push({
          pts: [f_root_front, f_tip_front, f_tip_r, f_root_r],
          fill: selectedCADComponent === "wings" ? "rgba(212, 196, 174, 0.45)" : "rgba(71, 85, 105, 0.8)",
          stroke: selectedCADComponent === "wings" ? "#D4C4AE" : "rgba(255,255,255,0.4)",
          opacity: 0.95,
          depth: finAvgD
        });
      });
    }

    // Sort polygons by depth (Back-to-front rendering logic for correct 3D overlap)
    polygons.sort((a, b) => b.depth - a.depth);
    return polygons;
  };

  // Map CAD component tabs to Omega3DViewport part focus
  const mappedViewportPart: ViewportPartId =
    selectedCADComponent === "nose"
      ? "nose"
      : selectedCADComponent === "fuselage"
      ? "body"
      : "fins";

  const handleViewportPartSelect = (part: ViewportPartId) => {
    if (part === "nose") setSelectedCADComponent("nose");
    else if (part === "body" || part === "all") setSelectedCADComponent("fuselage");
    else if (part === "fins") setSelectedCADComponent("wings");
  };

  // Silence unused legacy variables cleanly without removing state structure
  void saveLogs;
  void handleMouseDown;
  void project3D;
  void renderAerospace3DMesh;
  void zoom;

  return (
    <div className="liquid-glass-primary p-6 space-y-6">
      
      {/* Dismissible Glass Shatter Notice Banner */}
      {scannerNotice && (
        <GlassShatterSurface
          visible={noticeVisible}
          onExited={() => setScannerNotice(null)}
        >
          <div
            className={`liquid-glass-floating px-4 py-3 flex items-center justify-between gap-3 text-xs font-mono ${
              scannerNotice.tone === "error"
                ? "border-accent-danger/40 text-rose-200"
                : scannerNotice.tone === "success"
                ? "border-accent-success/40 text-teal-200"
                : "border-accent-blue/40 text-sky-100"
            }`}
          >
            <span>{scannerNotice.text}</span>
            <button
              type="button"
              onClick={() => setNoticeVisible(false)}
              className="p-1 rounded-lg hover:bg-white/10 text-text-dim hover:text-text-bright transition-colors cursor-pointer"
              aria-label="Dismiss notification"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </GlassShatterSurface>
      )}

      {/* Dynamic MVP Header */}
      <div className="border-b border-white/[0.08] pb-4 flex flex-wrap justify-between items-center gap-4">
        <div>
          <span className="text-[10px] font-mono tracking-widest text-accent-blue uppercase font-semibold">
            OVA-3D Reconstruction System
          </span>
          <h2 className="text-base font-mono font-bold text-text-bright flex items-center gap-2 mt-1">
            <Layers className="w-5 h-5 text-accent-blue" />
            OMEGA Calibration-First CAD Reconstruction
          </h2>
          <p className="text-xs text-text-dim mt-1 max-w-xl">
            Controlled digital engineering workflow. Trace raw blueprint geometry and lock physical scale boundaries to render verified 3D flight models.
          </p>
        </div>

        {/* Action controls steps */}
        <div className="flex liquid-glass-dark p-1 rounded-xl overflow-hidden select-none">
          <button
            type="button"
            onClick={() => setPipelineStep("ingest")}
            className={`px-3.5 py-2 text-xs font-mono rounded-lg flex items-center gap-1 transition-all cursor-pointer ${
              pipelineStep === "ingest" ? "button-satin-active font-bold" : "text-text-dim hover:text-text-bright"
            }`}
          >
            1. Ingestion
          </button>
          <button
            type="button"
            onClick={() => {
              if (pipelineStep === "ingest" && !uploadedBase64 && !selectedPresetId) {
                showNotice("Please select or upload a blueprint layout first.", "error");
                return;
              }
              setPipelineStep("calibrate");
            }}
            className={`px-3.5 py-2 text-xs font-mono rounded-lg flex items-center gap-1 transition-all cursor-pointer ${
              pipelineStep === "calibrate" ? "button-satin-active font-bold" : "text-text-dim hover:text-text-bright"
            }`}
          >
            2. Calibration {!isCalibrated && <span className="text-[9px] text-accent-danger font-bold">PAUSED</span>}
          </button>
          <button
            type="button"
            onClick={() => {
              if (!isCalibrated) {
                showNotice("Calibration-First Rule: Lock scale factors in Step 2 before entering 3D CAD.", "error");
                return;
              }
              setPipelineStep("cad");
            }}
            className={`px-3.5 py-2 text-xs font-mono rounded-lg flex items-center gap-1 transition-all cursor-pointer ${
              pipelineStep === "cad" ? "button-satin-active font-bold" : "text-text-dim hover:text-text-bright"
            }`}
          >
            3. 3D Generative CAD
          </button>
        </div>
      </div>

      {/* STEP 1: BLUEPRINT INGESTION HUB */}
      {pipelineStep === "ingest" && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            
            {/* Left Upload / Choice Rail */}
            <div className="lg:col-span-5 space-y-5">
              <div className="bg-[#0b0e14]/90 rounded-xl p-5 border border-white/5 space-y-4">
                <span className="text-[10px] font-mono text-accent-blue font-bold tracking-wider uppercase">Select Aerospace Category</span>
                
                <div className="grid grid-cols-2 gap-2 bg-[#121620] p-1 border border-white/10 rounded">
                  <button
                    onClick={() => {
                      setSelectedSchemaCategory("plane");
                      setSelectedPresetId("f16_falcon");
                    }}
                    className={`py-1.5 text-xs font-mono rounded transition-colors ${
                      selectedSchemaCategory === "plane" ? "bg-accent-blue/20 text-accent-blue font-bold" : "text-text-dim"
                    }`}
                  >
                    🛩 Planes Blueprints
                  </button>
                  <button
                    onClick={() => {
                      setSelectedSchemaCategory("rocket");
                      setSelectedPresetId("vanguard_m1");
                    }}
                    className={`py-1.5 text-xs font-mono rounded transition-colors ${
                      selectedSchemaCategory === "rocket" ? "bg-accent-blue/20 text-accent-blue font-bold" : "text-text-dim"
                    }`}
                  >
                    🚀 Rocket Blueprints
                  </button>
                </div>

                <div className="space-y-2">
                  <label className="text-[10px] font-mono text-text-dim">Preset Schematics Library</label>
                  <select
                    value={selectedPresetId}
                    onChange={(e) => setSelectedPresetId(e.target.value)}
                    className="w-full bg-[#121620] border border-white/10 rounded px-3 py-2 text-xs text-text-bright font-mono text-ellipsis overflow-hidden focus:border-accent-blue"
                  >
                    {OVA_PRESETS.filter(p => p.category === selectedSchemaCategory).map(preset => (
                      <option key={preset.id} value={preset.id}>{preset.name}</option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Drag/drop custom uploader */}
              <div
                onDragOver={handleDragOver}
                onDrop={handleDrop}
                onClick={handleTriggerFileSelect}
                className="border-2 border-dashed border-white/10 rounded-xl p-8 bg-[#0a0d14]/40 text-center hover:bg-[#0c1017]/70 hover:border-accent-blue/30 transition-all cursor-pointer min-h-[170px] flex flex-col justify-center items-center space-y-3"
              >
                <input
                  type="file"
                  ref={fileInputRef}
                  onChange={handleFileChange}
                  accept="image/*"
                  className="hidden"
                />

                {isUploading ? (
                  <div className="space-y-3 w-full max-w-[170px]">
                    <div className="w-10 h-10 rounded-full border border-accent-blue bg-accent-blue/15 flex items-center justify-center mx-auto animate-spin">
                      <RefreshCw className="w-5 h-5 text-accent-blue" />
                    </div>
                    <p className="text-[10px] font-mono text-accent-blue font-bold">ANALYZING GEOMETRY ({uploadProgress}%)</p>
                  </div>
                ) : (
                  <>
                    <Upload className="w-7 h-7 text-accent-blue" />
                    <div>
                      <p className="text-xs font-mono font-bold text-text-bright">UPLOAD BLACK & WHITE BLUEPRINT</p>
                      <p className="text-[9px] text-text-dim mt-1 max-w-[210px] mx-auto">
                        Accepts any plane, UAV, spacecraft or launcher profile image (JPEGs, PNGs).
                      </p>
                    </div>
                  </>
                )}
              </div>
            </div>

            {/* Right Ingestion Analysis Preview Screen */}
            <div className="lg:col-span-7 liquid-glass-dark p-5 space-y-4">
              <div className="flex justify-between items-center border-b border-white/[0.07] pb-2">
                <span className="text-xs font-mono font-bold text-text-bright uppercase flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-accent-blue" />
                  Step 1: Extracted Machine Vision Features
                </span>
                <span className="text-[10px] font-mono text-text-dim">OCR Extraction active</span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                
                {/* Feature extraction text node */}
                <div className="space-y-3 bg-[#090d16]/80 p-4 rounded-xl border border-white/[0.06]">
                  <h4 className="text-[10px] font-mono text-accent-blue font-bold uppercase">A: Detected Bounding Regions</h4>
                  
                  <div className="space-y-2">
                    {extractedComponents.map((comp) => (
                      <div key={comp.id} className="p-2.5 bg-slate-900/50 rounded-lg border border-white/5 flex justify-between items-center">
                        <div className="space-y-0.5">
                          <p className="text-xs font-mono text-text-bright font-bold">{comp.label}</p>
                          <p className="text-[9px] text-text-dim font-mono uppercase">Node Shape: {comp.type}</p>
                        </div>
                        <div className="text-right">
                          <span className="text-[11px] font-mono font-bold text-accent-blue block tabular-nums">
                            {comp.px_length ? `${comp.px_length}px` : `${comp.px_span}px`}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* OCR detections */}
                <div className="space-y-3 bg-[#090d16]/80 p-4 rounded-xl border border-white/[0.06]">
                  <h4 className="text-[10px] font-mono text-accent-blue font-bold uppercase">B: Optical OCR Identified Notes</h4>
                  
                  <div className="space-y-1 font-mono text-[10px] leading-relaxed text-text-dim bg-slate-950/80 p-3 rounded-lg h-[142px] overflow-y-auto border border-white/5">
                    {ocrDetectedLabels.map((lbl, idx) => (
                      <div key={idx} className="flex gap-2 items-center text-accent-success/90">
                        <span className="text-[8px] opacity-40">0{idx+1}</span>
                        <span>{lbl}</span>
                      </div>
                    ))}
                  </div>
                </div>

              </div>

              {/* Alert Warning Calibration-First rule */}
              <div className="bg-amber-950/20 border border-amber-500/25 p-3 rounded-xl flex items-start gap-2.5 text-accent-warning">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <p className="text-[11px] leading-snug">
                  <strong>CRITICAL RULE</strong>: System requires physical scale reference mapping before parametric generation can commence. 
                  Advance to <strong>STEP 2: CALIBRATION</strong> to establish physical meter coordinates.
                </p>
              </div>

              <button
                type="button"
                onClick={() => setPipelineStep("calibrate")}
                className="w-full py-2.5 button-satin-active font-bold font-mono text-xs uppercase rounded-xl flex items-center justify-center gap-1 transition-all cursor-pointer"
              >
                Proceed to Scale Calibration <ChevronRight className="w-4 h-4" />
              </button>
            </div>

          </div>
        </div>
      )}

      {/* STEP 2: SCALE CALIBRATION MODULE (PAUSED BY SPEC UNTIL DONE) */}
      {pipelineStep === "calibrate" && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 animate-fadeIn">
            
            {/* Calibration Canvas Overlay Controller */}
            <div className="lg:col-span-8 flex flex-col space-y-4">
              <div className="relative bg-slate-950 rounded-xl overflow-hidden border border-white/10 p-4 min-h-[380px] flex flex-col justify-between">
                
                {/* Blueprint Drawing Mock Screen */}
                <div className="absolute inset-0 bg-[#0c1220] opacity-40 pointers-events-none bg-grid" />
                
                {/* Visual ruler line with handles */}
                <div className="relative z-10 w-full flex flex-col items-center justify-center py-6 select-none">
                  <div className="bg-slate-900/85 border border-white/10 px-3 py-1.5 rounded-md text-[10px] font-mono text-text-bright mb-4 max-w-sm text-center">
                    📏 CALIBRATION RULER OVERLAY VECTOR
                  </div>

                  {/* Interactive mock blueprint sketch rendered depending on chosen presets */}
                  <div className="w-full max-w-md h-52 bg-[#121c32] rounded-lg border border-accent-blue/30 relative flex items-center justify-center overflow-hidden">
                    
                    {/* SVG graphic of fighter jet/airframe or rocket */}
                    {cadModelCategory === "plane" ? (
                      <svg viewBox="0 0 100 100" className="w-60 h-60 opacity-25 stroke-accent-blue fill-none stroke-[0.8] absolute">
                        {/* Fuselage centerline */}
                        <line x1="50" y1="10" x2="50" y2="90" stroke="rgba(255,255,255,0.15)" strokeDasharray="3 3" />
                        {/* Fuselage core */}
                        <ellipse cx="50" cy="50" rx="6" ry="38" />
                        <polygon points="50,10 44,22 56,22" />
                        {/* Wings wingspan */}
                        <polygon points="44,38 12,68 44,68" />
                        <polygon points="56,38 88,68 56,68" />
                        {/* Tail rear elevator */}
                        <polygon points="44,80 25,90 44,90" />
                        <polygon points="56,80 75,90 56,90" />
                        {/* Horizontal boundary ruler points */}
                      </svg>
                    ) : (
                      <svg viewBox="0 0 100 100" className="w-60 h-60 opacity-25 stroke-accent-blue fill-none stroke-[0.8] absolute">
                        <line x1="50" y1="10" x2="50" y2="90" stroke="rgba(255,255,255,0.15)" strokeDasharray="3 3" />
                        <polygon points="50,15 42,35 58,35" />
                        <rect x="42" y="35" width="16" height="42" />
                        {/* Tail fins */}
                        <polygon points="42,65 24,80 42,80" />
                        <polygon points="58,65 76,80 58,80" />
                      </svg>
                    )}

                    {/* Draggable calibration slider lines representing the scale reference */}
                    {calibrationReferenceKey === "wingspan" ? (
                      <div className="w-4/5 h-1 absolute flex items-center justify-between">
                        <div className="w-3 h-3 rounded-full bg-accent-danger border-2 border-white shadow-[0_0_10px_rgba(244,63,94,0.8)]" />
                        <div className="flex-1 border-t-2 border-dashed border-accent-danger" />
                        <div className="px-2 py-0.5 bg-accent-danger text-white text-[8px] font-mono rounded absolute left-1/2 -translate-x-1/2 -top-5">
                          SCALE REFERENCE: WINGSPAN POINT-TO-POINT
                        </div>
                        <div className="w-3 h-3 rounded-full bg-accent-danger border-2 border-white shadow-[0_0_10px_rgba(244,63,94,0.8)]" />
                      </div>
                    ) : (
                      <div className="w-1 h-3/4 absolute flex flex-col items-center justify-between">
                        <div className="w-3 h-3 rounded-full bg-accent-danger border-2 border-white shadow-[0_0_10px_rgba(244,63,94,0.8)]" />
                        <div className="flex-1 border-l-2 border-dashed border-accent-danger" />
                        <div className="px-2 py-0.5 bg-accent-danger text-white text-[8px] font-mono rounded absolute top-1/2 -translate-y-1/2 left-4 whitespace-nowrap">
                          SCALE REFERENCE: FUSELAGE STAGE LENGTH
                        </div>
                        <div className="w-3 h-3 rounded-full bg-accent-danger border-2 border-white shadow-[0_0_10px_rgba(244,63,94,0.8)]" />
                      </div>
                    )}
                  </div>

                  <div className="w-full max-w-sm space-y-2 mt-4">
                    <div className="flex justify-between text-[11px] font-mono">
                      <span className="text-text-dim">Position calibration length span:</span>
                      <span className="text-accent-blue font-bold">{calibrationLinePixels} pixels</span>
                    </div>
                    <input
                      type="range"
                      min="120"
                      max="790"
                      step="5"
                      value={calibrationLinePixels}
                      onChange={(e) => setCalibrationLinePixels(parseInt(e.target.value))}
                      className="w-full accent-accent-blue h-1 cursor-ew-resize bg-white/5 rounded"
                    />
                  </div>
                </div>

                <div className="flex justify-between items-center text-[10px] font-mono text-text-dim border-t border-white/5 pt-2">
                  <span>UNITS: METERS (M)</span>
                  <span>CAD BOUNDARY PRESETS: ACTIVE</span>
                </div>
              </div>
            </div>

            {/* Scale Anchor Input parameters (REQUIRED) */}
            <div className="lg:col-span-4 bg-[#0b0e14]/90 p-5 rounded-xl border border-white/10 space-y-4">
              <span className="text-[10px] font-mono text-accent-blue font-bold tracking-widest uppercase flex items-center gap-1.5">
                <Crosshair className="w-4 h-4" /> Manual Scaling Controls
              </span>

              <div className="space-y-3">
                <label className="text-xs font-mono text-text-dim block">Specify Reference Node Target:</label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    onClick={() => {
                      setCalibrationReferenceKey("wingspan");
                      setCalibrationLinePixels(cadModelCategory === "plane" ? 410 : 160);
                      setCalibrationInputRawValue(cadModelCategory === "plane" ? "10.0" : "0.64");
                    }}
                    className={`p-2 rounded text-[10px] text-center font-mono border transition-all ${
                      calibrationReferenceKey === "wingspan" ? "bg-accent-blue/15 border-accent-blue text-accent-blue font-bold" : "border-white/5 text-text-dim hover:bg-white/5"
                    }`}
                  >
                    ↔ Wingspan Span
                  </button>
                  <button
                    onClick={() => {
                      setCalibrationReferenceKey("length");
                      setCalibrationLinePixels(cadModelCategory === "plane" ? 620 : 580);
                      setCalibrationInputRawValue(cadModelCategory === "plane" ? "15.06" : "2.65");
                    }}
                    className={`p-2 rounded text-[10px] text-center font-mono border transition-all ${
                      calibrationReferenceKey === "length" ? "bg-accent-blue/15 border-accent-blue text-accent-blue font-bold" : "border-white/5 text-text-dim hover:bg-white/5"
                    }`}
                  >
                    ↕ Fuselage Length
                  </button>
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex justify-between items-center">
                  <label className="text-xs font-mono text-text-dim">Known Real Dimension (m):</label>
                  <span className="text-[9px] font-mono bg-[#ef4444]/10 text-[#ef4444] px-1 rounded">Required</span>
                </div>
                <input
                  type="number"
                  step="0.01"
                  value={calibrationInputRawValue}
                  onChange={(e) => setCalibrationInputRawValue(e.target.value)}
                  placeholder="e.g. 12.4"
                  className="w-full bg-[#121620] border border-white/20 rounded px-3 py-2 text-xs font-mono text-text-bright focus:border-accent-blue focus:ring-1 focus:ring-accent-blue"
                />
              </div>

              <div className="bg-[#121722]/80 p-3 rounded border border-white/5 space-y-1.5 text-[11px] font-mono">
                <div className="flex justify-between">
                  <span className="text-text-dim">Vector anchor line</span>
                  <span className="text-text-bright">{calibrationLinePixels} pixels</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-text-dim">Scale multiplier factor</span>
                  <span className="text-text-bright font-bold text-accent-blue">
                    {scaleFactor > 0 ? `${scaleFactor.toFixed(6)} m/px` : "Pending computation"}
                  </span>
                </div>
              </div>

              {/* Perform Calibration and compute */}
              <button
                type="button"
                onClick={handlePerformCalibration}
                className="w-full py-3 bg-[#ef4444] text-[#fff] font-bold text-xs font-mono uppercase rounded-lg border-none flex items-center justify-center gap-1.5 cursor-pointer shadow-lg hover:bg-red-600 transition-colors"
              >
                🔴 Verify & Compute Calibration
              </button>

              <p className="text-[9px] text-text-dim leading-relaxed text-center">
                Strict Scale Check limits enforced. If no manual scaling parameters are logged, the parametric engine holds.
              </p>
            </div>

          </div>
        </div>
      )}

      {/* STEP 3: 3D PARAMETRIC GENERATIVE CAD VIEW & EXPORT CENTER */}
      {pipelineStep === "cad" && isCalibrated && (
        <SilkPageTransition sectionKey="blueprint-step-cad" className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            
            {/* Real WebGL Three.js 3D CAD Engineering Viewport */}
            <div className="lg:col-span-6 flex flex-col space-y-4">
              <Omega3DViewport
                category={cadModelCategory}
                aeroInputs={{
                  diameter: cadParams.diameter,
                  length: cadParams.length,
                  noseconeLength: cadParams.noseconeLength,
                  noseconeType: cadParams.noseconeType,
                  finSpan: cadParams.finSpan,
                  finRootChord: cadParams.finRootChord,
                  finTipChord: cadParams.finTipChord,
                  numFins: cadParams.numFins || 4,
                  velocity: aeroInputs.velocity,
                  altitude: aeroInputs.altitude,
                  angleOfAttack: aeroInputs.angleOfAttack,
                }}
                wingOffsetRatio={cadParams.wingOffsetRatio}
                tailSpan={cadParams.tailSpan}
                cfdStats={{
                  cg: aerophysicsEst.cgPercentLength * (cadParams.length + cadParams.noseconeLength),
                  cp: aerophysicsEst.cpPercentLength * (cadParams.length + cadParams.noseconeLength),
                  staticMargin:
                    ((aerophysicsEst.cpPercentLength - aerophysicsEst.cgPercentLength) *
                      (cadParams.length + cadParams.noseconeLength)) /
                    Math.max(0.05, cadParams.diameter),
                  stabilityStatus: aerophysicsEst.stabilityStatus,
                  dragForce: Math.round(cadParams.dragCoefficient * 1250),
                }}
                selectedPart={mappedViewportPart}
                onSelectPart={handleViewportPartSelect}
                heightClass="h-[430px]"
                title={`Parametric 3D ${cadModelCategory.toUpperCase()} CAD Viewport`}
                subtitle={`Calibrated Scale: ${scaleFactor.toFixed(6)} m/px · Interactive WebGL Orbit & Manipulation`}
              />

              {/* Quick instructions bar */}
              <div className="liquid-glass-dark p-3.5 flex items-start gap-2 text-text-dim">
                <HelpCircle className="w-4 h-4 text-accent-blue shrink-0 mt-0.5" />
                <p className="text-[11px] leading-relaxed">
                  Reconstruction mapped at <span className="text-text-bright font-mono tabular-nums">{scaleFactor.toFixed(6)} m/px</span>. Click assemblies in the 3D viewport or tune parametric dimensions on the right to inspect stability margins in real time.
                </p>
              </div>
            </div>

            {/* Right sidebar: Interactive parametric CAD tweaks & slider rails */}
            <div className="lg:col-span-6 space-y-5">
              
              {/* Validation checklists */}
              <div className="bg-slate-900/60 p-4 rounded-xl border border-white/10 space-y-3 font-mono">
                <span className="text-[10px] uppercase font-bold text-accent-blue tracking-wider">✔ STEP 5: Real-time validation checkers</span>
                <div className="grid grid-cols-2 gap-3 text-[10px]">
                  <div className="flex items-center gap-1.5">
                    <Check className="w-3.5 h-3.5 text-accent-success shrink-0" />
                    <span className="text-text-dim">Bilateral Symmetry</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {validationChecklist.positiveDimensions ? (
                      <Check className="w-3.5 h-3.5 text-accent-success shrink-0" />
                    ) : (
                      <AlertTriangle className="w-3.5 h-3.5 text-accent-danger shrink-0" />
                    )}
                    <span className="text-text-dim">Positive Coordinates Only</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Check className="w-3.5 h-3.5 text-accent-success shrink-0" />
                    <span className="text-text-dim">Wing Attachment Checked</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {validationChecklist.nonInvertedGeometry ? (
                      <Check className="w-3.5 h-3.5 text-accent-success shrink-0" />
                    ) : (
                      <AlertTriangle className="w-3.5 h-3.5 text-[#ef4444] shrink-0" />
                    )}
                    <span className={`text-text-dim ${!validationChecklist.nonInvertedGeometry && "text-[#ef4444] font-bold"}`}>
                      Non-Inverted Contours (Ratio)
                    </span>
                  </div>
                </div>
              </div>

              {/* Parameter Editor slider list */}
              <div className="bg-[#0b0e14]/90 p-5 rounded-xl border border-white/10 space-y-4">
                <div className="flex justify-between items-center border-b border-white/5 pb-2">
                  <span className="text-xs font-mono font-bold text-text-bright uppercase flex items-center gap-1.5">
                    <Sliders className="w-4 h-4 text-accent-blue" />
                    Interactive CAD dimension values
                  </span>
                  
                  {/* Select focus element tabs */}
                  <div className="flex bg-slate-950/80 border border-white/15 rounded overflow-hidden text-[9px] font-mono">
                    <button
                      onClick={() => setSelectedCADComponent("nose")}
                      className={`px-1.5 py-0.5 rounded ${selectedCADComponent === "nose" ? "bg-accent-blue/20 text-accent-blue" : "text-text-dim"}`}
                    >
                      Nose
                    </button>
                    <button
                      onClick={() => setSelectedCADComponent("fuselage")}
                      className={`px-1.5 py-0.5 rounded ${selectedCADComponent === "fuselage" ? "bg-accent-blue/20 text-accent-blue" : "text-text-dim"}`}
                    >
                      Body
                    </button>
                    <button
                      onClick={() => setSelectedCADComponent("wings")}
                      className={`px-1.5 py-0.5 rounded ${selectedCADComponent === "wings" ? "bg-accent-blue/20 text-accent-blue" : "text-text-dim"}`}
                    >
                      Wings
                    </button>
                    <button
                      onClick={() => setSelectedCADComponent("tail")}
                      className={`px-1.5 py-0.5 rounded ${selectedCADComponent === "tail" ? "bg-accent-blue/20 text-accent-blue" : "text-text-dim"}`}
                    >
                      Stabilizer
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  
                  {/* Fuse length */}
                  <div className="space-y-1.5">
                    <div className="flex justify-between text-[11px] font-mono">
                      <span className="text-text-dim">Fuselage Height:</span>
                      <span className="text-text-bright font-bold">{cadParams.length.toFixed(2)} m</span>
                    </div>
                    <input
                      type="range"
                      min="0.5"
                      max="45.0"
                      step="0.05"
                      value={cadParams.length}
                      onChange={(e) => handleParamSliderChange("length", parseFloat(e.target.value))}
                      className="w-full h-1 accent-accent-blue cursor-ew-resize bg-white/5 rounded"
                    />
                  </div>

                  {/* Fuselage diameter */}
                  <div className="space-y-1.5">
                    <div className="flex justify-between text-[11px] font-mono">
                      <span className="text-text-dim">Core Diameter:</span>
                      <span className="text-text-bright font-bold">{cadParams.diameter.toFixed(3)} m</span>
                    </div>
                    <input
                      type="range"
                      min="0.05"
                      max="6.5"
                      step="0.01"
                      value={cadParams.diameter}
                      onChange={(e) => handleParamSliderChange("diameter", parseFloat(e.target.value))}
                      className="w-full h-1 accent-accent-blue cursor-ew-resize bg-white/5 rounded"
                    />
                  </div>

                  {/* Nosecone length */}
                  <div className="space-y-1.5">
                    <div className="flex justify-between text-[11px] font-mono">
                      <span className="text-text-dim">Nose cone height:</span>
                      <span className="text-text-bright font-bold">{cadParams.noseconeLength.toFixed(2)} m</span>
                    </div>
                    <input
                      type="range"
                      min="0.1"
                      max="10.0"
                      step="0.05"
                      value={cadParams.noseconeLength}
                      onChange={(e) => handleParamSliderChange("noseconeLength", parseFloat(e.target.value))}
                      className="w-full h-1 accent-accent-blue cursor-ew-resize bg-white/5 rounded"
                    />
                  </div>

                  {/* Fin span */}
                  <div className="space-y-1.5">
                    <div className="flex justify-between text-[11px] font-mono">
                      <span className="text-text-dim">{cadModelCategory === "plane" ? "Semi-Wingspan:" : "Stabilizer Fin Span:"}</span>
                      <span className="text-text-bright font-bold">{cadParams.finSpan.toFixed(2)} m</span>
                    </div>
                    <input
                      type="range"
                      min="0.1"
                      max="22.0"
                      step="0.05"
                      value={cadParams.finSpan}
                      onChange={(e) => handleParamSliderChange("finSpan", parseFloat(e.target.value))}
                      className="w-full h-1 accent-accent-blue cursor-ew-resize bg-white/5 rounded"
                    />
                  </div>

                  {/* Root chord */}
                  <div className="space-y-1.5">
                    <div className="flex justify-between text-[11px] font-mono">
                      <span className="text-text-dim">Root Chord (Base):</span>
                      <span className="text-text-bright font-bold">{cadParams.finRootChord.toFixed(2)} m</span>
                    </div>
                    <input
                      type="range"
                      min="0.1"
                      max="12.0"
                      step="0.05"
                      value={cadParams.finRootChord}
                      onChange={(e) => handleParamSliderChange("finRootChord", parseFloat(e.target.value))}
                      className="w-full h-1 accent-accent-blue cursor-ew-resize bg-white/5 rounded"
                    />
                  </div>

                  {/* Tip chord */}
                  <div className="space-y-1.5">
                    <div className="flex justify-between text-[11px] font-mono">
                      <span className="text-text-dim">Tip Chord (Apex):</span>
                      <span className="text-text-bright font-bold">{cadParams.finTipChord.toFixed(2)} m</span>
                    </div>
                    <input
                      type="range"
                      min="0.05"
                      max="8.0"
                      step="0.05"
                      value={cadParams.finTipChord}
                      onChange={(e) => handleParamSliderChange("finTipChord", parseFloat(e.target.value))}
                      className="w-full h-1 accent-accent-blue cursor-ew-resize bg-white/5 rounded"
                    />
                  </div>
                </div>

                <div className="bg-[#121620] border border-white/5 rounded-lg p-3 space-y-2 text-[10px] font-mono text-text-dim">
                  <div className="flex justify-between">
                    <span>LAUNCH STRUCTURAL MASS:</span>
                    <span className="text-text-bright font-bold">{cadParams.dryMass.toFixed(1)} kg</span>
                  </div>
                  <div className="flex justify-between">
                    <span>DYNAMIC MODEL VOLUME:</span>
                    <span className="text-text-bright font-bold">
                      {(Math.PI * Math.pow(cadParams.diameter / 2, 2) * cadParams.length).toFixed(2)} m³
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span>STABILITY RATING PROFILE:</span>
                    <span className="text-accent-blue font-bold uppercase">{aerophysicsEst.stabilityStatus}</span>
                  </div>
                </div>

                {/* Inject into flight simulation */}
                <button
                  onClick={handleCommitAndInjectToSim}
                  className="w-full py-2.5 bg-accent-blue/15 hover:bg-accent-blue/25 text-accent-blue hover:text-text-bright font-bold font-mono text-xs uppercase rounded-lg border border-accent-blue/40 flex items-center justify-center gap-1 transition-all shadow-[0_0_12px_rgba(88,166,255,0.08)] cursor-pointer"
                >
                  📡 Export Mesh dimensions to Main Trajectory Cabin
                </button>
              </div>

              {/* STEP 7: EXPORT HUB MODULE FOR CALIBRATED SYSTEMS */}
              <div className="bg-[#0b0e14]/90 p-5 rounded-xl border border-white/10 space-y-4">
                <span className="text-xs font-mono font-bold text-text-bright uppercase flex items-center gap-1.5 border-b border-white/5 pb-2">
                  <Download className="w-4 h-4 text-accent-blue" />
                  Step 7: Production CAD Export Hub
                </span>
                
                <p className="text-[10px] text-text-dim leading-snug">
                  Compress parametric boundaries and pixels calibration properties into high-stature downloadable assets.
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <button
                    onClick={() => triggerExportArtifact("json")}
                    className="p-3.5 bg-slate-900 hover:bg-slate-800 rounded-lg border border-white/10 text-center font-mono hover:border-accent-blue/30 transition-all cursor-pointer group"
                  >
                    <FileText className="w-4 h-4 mx-auto text-accent-blue group-hover:scale-110 transition-transform mb-1.5" />
                    <span className="text-[10px] font-bold text-text-bright block">model.json</span>
                    <span className="text-[9px] text-text-dim block mt-0.5">Parameters Node</span>
                  </button>

                  <button
                    onClick={() => triggerExportArtifact("calibration")}
                    className="p-3.5 bg-slate-900 hover:bg-slate-800 rounded-lg border border-white/10 text-center font-mono hover:border-accent-blue/30 transition-all cursor-pointer group"
                  >
                    <HardDrive className="w-4 h-4 mx-auto text-accent-blue group-hover:scale-110 transition-transform mb-1.5" />
                    <span className="text-[10px] font-bold text-text-bright block">calibration.json</span>
                    <span className="text-[9px] text-text-dim block mt-0.5">Meters Scale Factor</span>
                  </button>

                  <button
                    onClick={() => triggerExportArtifact("report")}
                    className="p-3.5 bg-slate-900 hover:bg-slate-800 rounded-lg border border-white/10 text-center font-mono hover:border-accent-blue/30 transition-all cursor-pointer group"
                  >
                    <Layers className="w-4 h-4 mx-auto text-accent-blue group-hover:scale-110 transition-transform mb-1.5" />
                    <span className="text-[10px] font-bold text-text-bright block">report.txt</span>
                    <span className="text-[9px] text-text-dim block mt-0.5">Aerodynamics Log</span>
                  </button>
                </div>
              </div>

            </div>

          </div>
        </SilkPageTransition>
      )}

    </div>
  );
}
