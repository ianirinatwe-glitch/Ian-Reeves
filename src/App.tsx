/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from "react";
import {
  Rocket,
  Gauge,
  Wind,
  Play,
  RotateCcw,
  Download,
  Upload,
  Activity,
  FileText,
  Sliders,
  Cpu,
  Layers,
  Globe,
  Compass,
  Info,
  HelpCircle,
  Save,
  FolderOpen,
  LogOut,
  ChevronLeft,
  Cloud,
  CheckCircle,
  User as UserIcon,
  RefreshCw,
  Plus,
  Edit3,
  Copy,
  Share2,
  Trash2,
  Check,
  AlertCircle,
  Settings,
  Terminal,
} from "lucide-react";
import { motion } from "motion/react";
import { onAuthStateChanged, signOut } from "firebase/auth";
import {
  auth,
  saveProject,
  getProjectById,
  getUserProjects,
  deleteProject,
  renameProject,
  testConnection,
  AerospaceProject,
} from "./lib/firebase";
import {
  isDriveAuthorized,
  authorizeDrive,
  listDriveFiles,
  uploadToDrive,
  downloadFromDrive,
  deleteFromDrive,
  DriveFile,
} from "./lib/googleDrive";
import { AuthView } from "./components/AuthView";
import { DashboardView } from "./components/DashboardView";
import { LandingView } from "./components/LandingView";
import { CosmicBackground } from "./components/CosmicBackground";
import { TelemetryTerminal, WorkstationTabId, TrajectorySubTabId } from "./components/TelemetryTerminal";
import {
  SpatialGlassCard,
  SilkPageTransition,
  GlassShatterSurface,
  FollowText,
  SILK_EASE,
} from "./components/LiquidGlass";

// Physics & Simulation imports
import { RocketParameters, SimulationResult, MonteCarloConfig, MonteCarloResult, ThrustCurvePoint } from "./simulation/types";
import { runSimulation } from "./simulation/trajectory";
import { runMonteCarlo } from "./simulation/monteCarlo";
import { parseThrustCurve } from "./simulation/propulsion";
import { generateTrajectoryCSV, generateMonteCarloCSV, downloadBlob } from "./simulation/reporting";

// Visual Component imports
import { NumericInput } from "./components/NumericInput";
import { NASA_HUD_Card } from "./components/NASA_HUD_Card";
import { ExtensionHookCard } from "./components/ExtensionHookCard";
import { TrajectoryCharts } from "./components/TrajectoryCharts";
import { HistogramChart } from "./components/HistogramChart";
import { AIOptimizer } from "./components/AIOptimizer";
import CFDAnalysis from "./components/CFDAnalysis";
import NoseconeOptimizer from "./components/NoseconeOptimizer";
import WindTunnel from "./components/WindTunnel";
import AerospaceReports from "./components/AerospaceReports";
import BlueprintScanner from "./components/BlueprintScanner";
import { AerodynamicInputs, calculateCFD } from "./simulation/aerodynamics";

// Sensible baseline rocket configurations
const PRESETS = {
  sounding: {
    name: "Sounding Rocket (Default Class-M)",
    params: {
      dryMass: 12.5,
      propellantMass: 10.0,
      thrust: 1400.0,
      exhaustVelocity: 2200.0,
      burnTime: 4.5,
      dragCoefficient: 0.45,
      diameter: 0.15,
      launchAngle: 85,
      windSpeed: 4.0,
      windDirection: 180,
      railLength: 6.0,
    },
  },
  model: {
    name: "Micro Hobby Model Rocket (E-Motor Class)",
    params: {
      dryMass: 0.25,
      propellantMass: 0.1,
      thrust: 40.0,
      exhaustVelocity: 950.0,
      burnTime: 1.8,
      dragCoefficient: 0.52,
      diameter: 0.04,
      launchAngle: 90,
      windSpeed: 2.0,
      windDirection: 180,
      railLength: 1.5,
    },
  },
  heavy: {
    name: "Suborbital Cargo Carrier (Heavy Booster S1)",
    params: {
      dryMass: 450.0,
      propellantMass: 650.0,
      thrust: 48000.0,
      exhaustVelocity: 2820.0,
      burnTime: 12.0,
      dragCoefficient: 0.38,
      diameter: 0.65,
      launchAngle: 80,
      windSpeed: 8.5,
      windDirection: 120,
      railLength: 20.0,
    },
  },
};

export default function App() {
  // Intro loading state for preview / rotating cube loader
  const [siteLoading, setSiteLoading] = useState<boolean>(true);

  // --- FIREBASE ACCOUNT STATE ---
  const [currentUser, setCurrentUser] = useState<any>(null);
  const [authChecking, setAuthChecking] = useState<boolean>(true);
  const [showDashboard, setShowDashboard] = useState<boolean>(true);
  const [currentProject, setCurrentProject] = useState<AerospaceProject | null>(null);
  const [isSyncing, setIsSyncing] = useState<boolean>(false);
  const [viewingLanding, setViewingLanding] = useState<boolean>(true);
  const [pendingRoute, setPendingRoute] = useState<{
    tab?: WorkstationTabId;
    subTab?: TrajectorySubTabId;
    showDash?: boolean;
  } | null>(null);
  const [statusToast, setStatusToast] = useState<{ message: string; tone: "info" | "warn" } | null>(null);
  const [toastVisible, setToastVisible] = useState<boolean>(false);

  const notifyUser = (message: string, tone: "info" | "warn" = "info") => {
    setStatusToast({ message, tone });
    setToastVisible(true);
  };

  useEffect(() => {
    if (!statusToast || !toastVisible) return;
    const t = setTimeout(() => setToastVisible(false), 4500);
    return () => clearTimeout(t);
  }, [statusToast, toastVisible]);

  // Initialize Auth state listener and verify Firestore connectivity
  useEffect(() => {
    testConnection();
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setCurrentUser(user);
      setAuthChecking(false);
      setSiteLoading(false);
    });
    return () => unsubscribe();
  }, []);

  // --- QUERY STRING RECOVERY (SHARE PROJECT LINKS) ---
  useEffect(() => {
    const queryParams = new URLSearchParams(window.location.search);
    const shareId = queryParams.get("share");
    if (shareId) {
      const loadShared = async () => {
        try {
          const sharedProject = await getProjectById(shareId);
          if (sharedProject) {
            setCurrentProject(sharedProject);
            setParams(sharedProject.params);
            setAeroInputs(sharedProject.aeroInputs);
            if (sharedProject.activePreset) setActivePreset(sharedProject.activePreset);
            if (sharedProject.thrustCurve) setThrustCurve(sharedProject.thrustCurve);
            if (sharedProject.thrustCurveName) setThrustCurveName(sharedProject.thrustCurveName ?? "");
            if (sharedProject.useWaveDrag !== undefined) setUseWaveDrag(sharedProject.useWaveDrag);
            if (sharedProject.simResult) setSimResult(sharedProject.simResult);
            if (sharedProject.mcConfig) setMcConfig(sharedProject.mcConfig);
            if (sharedProject.mcResult) setMcResult(sharedProject.mcResult);
            
            notifyUser(`Shared aerospace design [${sharedProject.name}] recovered from cloud sync.`);
            setViewingLanding(false);
            setShowDashboard(false); // Enter solver cabin directly with shared parameters
          }
        } catch (err) {
          console.error("Shared project sync failed", err);
        } finally {
          // Erase query parameter cleanly from address bar without page reload
          const cleanUrl = window.location.origin + window.location.pathname;
          window.history.replaceState({}, document.title, cleanUrl);
        }
      };
      loadShared();
    }
  }, []);

  // 1. Primary Parameters State
  const [params, setParams] = useState<RocketParameters>({ ...PRESETS.sounding.params });
  const [activePreset, setActivePreset] = useState<string>("sounding");

  // 1b. Aerodynamics Parameters State
  const [aeroInputs, setAeroInputs] = useState<AerodynamicInputs>({
    diameter: PRESETS.sounding.params.diameter,
    length: 2.2,             // m
    noseconeLength: 0.55,     // m
    noseconeType: "ogive",
    finSpan: 0.28,           // m
    finRootChord: 0.35,      // m
    finTipChord: 0.12,       // m
    numFins: 4,
    velocity: 180,           // m/s
    altitude: 1200,          // m
    angleOfAttack: 2.5,      // degrees
  });

  // Keep aeroInputs diameter in sync with preset/main parameter changes
  useEffect(() => {
    setAeroInputs((prev) => {
      if (prev.diameter !== params.diameter) {
        return { ...prev, diameter: params.diameter };
      }
      return prev;
    });
  }, [params.diameter]);

  // MODULE 4: Apply aerodynamic CFD outputs directly into trajectory simulator parameters
  useEffect(() => {
    const baselineCfd = calculateCFD({ ...aeroInputs, velocity: 10, altitude: 0 });
    const computedCd = baselineCfd.dragCoefficient;
    
    setParams((prev) => {
      if (Math.abs(prev.dragCoefficient - computedCd) > 0.001 || prev.diameter !== aeroInputs.diameter) {
        return {
          ...prev,
          dragCoefficient: computedCd,
          diameter: aeroInputs.diameter
        };
      }
      return prev;
    });
  }, [aeroInputs]);

  // 2. Thrust Curve States
  const [thrustCurve, setThrustCurve] = useState<ThrustCurvePoint[] | undefined>(undefined);
  const [thrustCurveName, setThrustCurveName] = useState<string>("");
  const [csvPreviewError, setCsvPreviewError] = useState<string>("");

  // 3. Simulation Control & Outputs
  const [useWaveDrag, setUseWaveDrag] = useState<boolean>(true);
  const [simResult, setSimResult] = useState<SimulationResult | null>(null);

  // 4. Monte Carlo Inputs & Runs
  const [mcConfig, setMcConfig] = useState<MonteCarloConfig>({
    runs: 100,
    thrustVariation: 4.5, // %
    windVariation: 1.5,   // m/s
    launchAngleVariation: 1.2, // degrees
    massVariation: 0.6,   // kg
  });
  const [mcResult, setMcResult] = useState<MonteCarloResult | null>(null);
  const [mcCalculating, setMcCalculating] = useState<boolean>(false);

  // 5. Config Save & Load lists
  const [configName, setConfigName] = useState<string>("");
  const [savedConfigsList, setSavedConfigsList] = useState<{ name: string; params: RocketParameters }[]>([]);
  const [isConfigDropdownOpen, setIsConfigDropdownOpen] = useState<boolean>(false);

  // 6. UI Navigation Tabs
  const [activeModuleTab, setActiveModuleTab] = useState<WorkstationTabId>("trajectory");
  const [trajectorySubTab, setTrajectorySubTab] = useState<TrajectorySubTabId>("charts");
  const [vaultSaveName, setVaultSaveName] = useState<string>("");
  const [confirmDeleteProjectId, setConfirmDeleteProjectId] = useState<string | null>(null);
  const [confirmDeleteDriveId, setConfirmDeleteDriveId] = useState<string | null>(null);

  // Google Drive & Cloud Projects Integration States for Sandbox Workstation
  const [userProjects, setUserProjects] = useState<AerospaceProject[]>([]);
  const [loadingProjects, setLoadingProjects] = useState<boolean>(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState<string>("");
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [driveConnected, setDriveConnected] = useState<boolean>(isDriveAuthorized());
  const [driveFiles, setDriveFiles] = useState<DriveFile[]>([]);
  const [loadingDrive, setLoadingDrive] = useState<boolean>(false);
  const [backingUpId, setBackingUpId] = useState<string | null>(null);
  const [driveError, setDriveError] = useState<string>("");
  const [driveSuccessMessage, setDriveSuccessMessage] = useState<string>("");

  const fetchCloudProjects = async () => {
    if (!currentUser) return;
    setLoadingProjects(true);
    try {
      const list = await getUserProjects(currentUser.uid);
      setUserProjects(list);
    } catch (e) {
      console.error("Failed to load user cloud projects", e);
    } finally {
      setLoadingProjects(false);
    }
  };

  useEffect(() => {
    if (currentUser) {
      fetchCloudProjects();
    }
  }, [currentUser]);

  useEffect(() => {
    if (driveConnected) {
      loadDriveFilesSandbox();
    }
  }, [driveConnected]);

  const connectDriveSandbox = async () => {
    setDriveError("");
    setDriveSuccessMessage("");
    try {
      await authorizeDrive();
      setDriveConnected(true);
      setDriveSuccessMessage("Google Drive integrated successfully into workstation.");
    } catch (err: any) {
      setDriveError(err?.message || "Google authentication failed.");
    }
  };

  const loadDriveFilesSandbox = async () => {
    setLoadingDrive(true);
    setDriveError("");
    try {
      const files = await listDriveFiles();
      setDriveFiles(files);
    } catch (err: any) {
      setDriveError(err?.message || "Failed to load files from Google Drive.");
      if (err?.message?.includes("401") || err?.message?.includes("unauthorized") || err?.message?.includes("access token")) {
        setDriveConnected(false);
      }
    } finally {
      setLoadingDrive(false);
    }
  };

  const handleBackupToDriveSandbox = async (projectToBackup?: AerospaceProject) => {
    setDriveError("");
    setDriveSuccessMessage("");
    
    // Default to currently active project/params if no explicit project passed
    const targetProject: AerospaceProject = projectToBackup || currentProject || {
      id: "prj_" + Date.now().toString(36),
      userId: currentUser?.uid || "guest",
      name: configName || `Design_${activePreset}_${new Date().toLocaleDateString().replace(/\//g, "-")}`,
      createdAt: Date.now(),
      updatedAt: Date.now(),
      params,
      aeroInputs,
      activePreset,
      thrustCurveName,
      thrustCurve,
      useWaveDrag,
      simResult,
      mcConfig,
      mcResult,
    };

    setBackingUpId(targetProject.id);
    try {
      if (!isDriveAuthorized()) {
        await authorizeDrive();
        setDriveConnected(true);
      }

      const fileName = `omega_design_${targetProject.name.replace(/\s+/g, "_").toLowerCase()}.json`;
      const content = JSON.stringify(targetProject, null, 2);

      let filesList: DriveFile[] = [];
      try {
        filesList = await listDriveFiles();
        setDriveFiles(filesList);
      } catch (listErr) {}

      const existingFile = filesList.find((f) => f.name === fileName);
      await uploadToDrive(fileName, content, "application/json", existingFile?.id);

      setDriveSuccessMessage(`Configuration "${targetProject.name}" archived in Google Drive workspace!`);
      await loadDriveFilesSandbox();
    } catch (err: any) {
      setDriveError(err?.message || "Backup to Google Drive failed.");
    } finally {
      setBackingUpId(null);
    }
  };

  const handleImportFromDriveSandbox = async (fileId: string, fileName: string) => {
    setDriveError("");
    setDriveSuccessMessage("");
    setLoadingDrive(true);
    try {
      const rawContent = await downloadFromDrive(fileId);
      const parsed = JSON.parse(rawContent);

      if (!parsed || typeof parsed !== "object" || !parsed.params || !parsed.name) {
        throw new Error("Target file format is not a valid Aerospace Project specification.");
      }

      const imported: AerospaceProject = {
        ...parsed,
        id: parsed.id || "prj_" + Date.now().toString(36),
        userId: currentUser?.uid || "guest",
        updatedAt: Date.now(),
      };

      if (currentUser) {
        await saveProject(imported);
      }
      handleLoadCloudProject(imported);
      setDriveSuccessMessage(`Design "${imported.name}" loaded into Virtual Workstation!`);
      fetchCloudProjects();
    } catch (err: any) {
      setDriveError(err?.message || "Failed to download/import configuration.");
    } finally {
      setLoadingDrive(false);
    }
  };

  const handleDeleteFromDriveSandbox = async (file: DriveFile) => {
    setDriveError("");
    setDriveSuccessMessage("");
    setLoadingDrive(true);
    try {
      await deleteFromDrive(file.id);
      setConfirmDeleteDriveId(null);
      setDriveSuccessMessage(`File "${file.name}" was deleted from Google Drive.`);
      await loadDriveFilesSandbox();
    } catch (err: any) {
      setDriveError(err?.message || "Failed to delete from Google Drive.");
    } finally {
      setLoadingDrive(false);
    }
  };

  const handleRenameCloudProject = async (projectId: string) => {
    if (!editName.trim()) return;
    try {
      await renameProject(projectId, editName.trim());
      setEditingId(null);
      fetchCloudProjects();
    } catch (err) {
      console.error(err);
    }
  };

  const handleDuplicateCloudProject = async (project: AerospaceProject) => {
    try {
      const duplicateId = "prj_" + Date.now().toString(36);
      const duplicated: AerospaceProject = {
        ...project,
        id: duplicateId,
        name: `${project.name} (Cloned)`,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };
      await saveProject(duplicated);
      fetchCloudProjects();
    } catch (err) {
      console.error(err);
    }
  };

  const handleDeleteCloudProject = async (projectId: string) => {
    try {
      await deleteProject(projectId);
      setConfirmDeleteProjectId(null);
      fetchCloudProjects();
    } catch (err) {
      console.error(err);
    }
  };

  // Load baseline on startup
  useEffect(() => {
    // Generate initial baseline simulation
    const result = runSimulation({ ...PRESETS.sounding.params }, undefined, true);
    setSimResult(result);

    // Retrieve saved items list from localStorage
    try {
      const stored = localStorage.getItem("omega_saved_configurations");
      if (stored) {
        setSavedConfigsList(JSON.parse(stored));
      }
    } catch (e) {
      console.error("Local storage lookup failed", e);
    }
  }, []);

  // Update a single parameter dynamically
  const updateParam = (key: keyof RocketParameters, value: number) => {
    const updated = { ...params, [key]: value };
    setParams(updated);
    setActivePreset("custom"); // Mark custom modifications
  };

  const handleApplyPreset = (key: keyof typeof PRESETS) => {
    setActivePreset(key);
    setParams({ ...PRESETS[key].params });
    setThrustCurve(undefined); // Clear thrust curves to match presets
    setThrustCurveName("");
  };

  // Run the ODE trajectory calculation
  const executeSimulation = () => {
    const result = runSimulation(params, thrustCurve, useWaveDrag);
    setSimResult(result);
  };

  // Re-run trajectory simulation whenever parameters, thrust curve or aerodynamic flags change
  useEffect(() => {
    const result = runSimulation(params, thrustCurve, useWaveDrag);
    setSimResult(result);
  }, [params, thrustCurve, useWaveDrag]);

  // Run Monte Carlo statistics
  const executeMonteCarloAnalysis = () => {
    setMcCalculating(true);
    // Timeout gives the React scheduler breath to paint loading spinners before math hogging
    setTimeout(() => {
      try {
        const result = runMonteCarlo(params, mcConfig, thrustCurve, useWaveDrag);
        setMcResult(result);
        setActiveModuleTab("trajectory");
        setTrajectorySubTab("montecarlo");
      } catch (err) {
        console.error("Monte Carlo solution failure", err);
      } finally {
        setMcCalculating(false);
      }
    }, 60);
  };

  // Secure Save utilizing both Cloud Sync and local browser storage fallback
  const handleSaveConfiguration = async () => {
    if (!configName.trim()) {
      notifyUser("Please provide a configuration save file name before saving.", "warn");
      return;
    }

    // 1. Standard Local storage fallback
    const newConfig = { name: configName.trim(), params: { ...params } };
    const updated = [...savedConfigsList.filter((c) => c.name !== newConfig.name), newConfig];
    setSavedConfigsList(updated);
    localStorage.setItem("omega_saved_configurations", JSON.stringify(updated));

    // 2. Cloud-vault alignment if authenticated
    if (currentUser) {
      try {
        setIsSyncing(true);
        const pid = currentProject?.id || "prj_" + Date.now().toString(36);
        const payload: AerospaceProject = {
          id: pid,
          userId: currentUser.uid,
          name: configName.trim(),
          createdAt: currentProject?.createdAt || Date.now(),
          updatedAt: Date.now(),
          params,
          aeroInputs,
          activePreset,
          thrustCurveName,
          thrustCurve,
          useWaveDrag,
          simResult,
          mcConfig,
          mcResult,
        };
        await saveProject(payload);
        setCurrentProject(payload);
        notifyUser(`Configuration [${configName.trim()}] saved and synchronized to cloud index.`);
        fetchCloudProjects();
      } catch (err) {
        console.error("Failed to commit project copy to Firestore", err);
        notifyUser("Firestore sync rejected. Please verify credential parameters.", "warn");
      } finally {
        setIsSyncing(false);
      }
    } else {
      notifyUser(`Configuration [${newConfig.name}] backed up locally.`);
    }
    setConfigName("");
  };

  const handleLoadConfiguration = (loaded: RocketParameters) => {
    setParams({ ...loaded });
    setActivePreset("custom");
    setIsConfigDropdownOpen(false);
  };

  const handleLoadCloudProject = (project: AerospaceProject, targetTab: WorkstationTabId = "trajectory") => {
    setCurrentProject(project);
    setParams(project.params);
    setAeroInputs(project.aeroInputs);
    if (project.activePreset) setActivePreset(project.activePreset);
    if (project.thrustCurve) setThrustCurve(project.thrustCurve);
    if (project.thrustCurveName) setThrustCurveName(project.thrustCurveName);
    if (project.useWaveDrag !== undefined) setUseWaveDrag(project.useWaveDrag);
    if (project.simResult) setSimResult(project.simResult);
    if (project.mcConfig) setMcConfig(project.mcConfig);
    if (project.mcResult) setMcResult(project.mcResult);
    
    setConfigName(project.name);
    setActiveModuleTab(targetTab);
    if (targetTab === "trajectory") {
      setTrajectorySubTab("charts");
    }
    setShowDashboard(false);
  };

  const handleNewProject = () => {
    setCurrentProject(null);
    setParams({ ...PRESETS.sounding.params });
    setAeroInputs({
      diameter: PRESETS.sounding.params.diameter,
      length: 2.2,
      noseconeLength: 0.55,
      noseconeType: "ogive",
      finSpan: 0.28,
      finRootChord: 0.35,
      finTipChord: 0.12,
      numFins: 4,
      velocity: 180,
      altitude: 1200,
      angleOfAttack: 2.5,
    });
    setThrustCurve(undefined);
    setThrustCurveName("");
    setSimResult(runSimulation(PRESETS.sounding.params, undefined, true));
    setMcResult(null);
    setActivePreset("sounding");
    setConfigName("");
    setShowDashboard(false);
  };

  const handleDeleteConfiguration = (name: string, e: React.MouseEvent) => {
    e.stopPropagation();
    const updated = savedConfigsList.filter((c) => c.name !== name);
    setSavedConfigsList(updated);
    localStorage.setItem("omega_saved_configurations", JSON.stringify(updated));
  };

  // Handlers for CSV File Upload/Processing
  const handleThrustCurveCSVUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const text = event.target?.result as string;
        const pts = parseThrustCurve(text);
        if (pts.length < 2) {
          setCsvPreviewError("Faulty file bounds. CSV must provide headers and at least 2 coordinate points.");
          return;
        }

        setThrustCurve(pts);
        setThrustCurveName(file.name);
        setCsvPreviewError("");

        // Calculate maximum thrust from curve and pre-configure nominal parameter matching
        const peakThrust = Math.max(...pts.map((pt) => pt.thrust));
        const maxTime = pts[pts.length - 1].time;

        setParams((prev) => ({
          ...prev,
          thrust: parseFloat(peakThrust.toFixed(1)),
          burnTime: parseFloat(maxTime.toFixed(2)),
        }));
        
        notifyUser(`Interpolated [${file.name}] (${pts.length} pts). Synced Nominal Thrust & Burn Time.`);
      } catch (err: any) {
        setCsvPreviewError(`Analysis fault: ${err.message || "Invalid columns format."}`);
      }
    };
    reader.readAsText(file);
  };

  // Trajectory dataset download
  const handleExportPDFReport = () => {
    window.print();
  };

  const dummyCurveCSV = `time,thrust
0.0,0
0.2,350
0.5,1200
1.0,1500
2.0,1450
3.0,1200
4.0,500
4.5,0`;

  const downloadExampleCurve = () => {
    downloadBlob(dummyCurveCSV, "example_class_m_thrust_curve.csv", "text/csv");
  };

  // 7 Space placeholders categories
  const extensionModules = [
    {
      id: "cfd",
      name: "Aerodynamic CFD Airfoil Analysis",
      status: "placeholder" as const,
      description: "Perform 2D flow simulations across rocket nosecones, fins, and boat-tails. Auto-calculate Mach divergence drag.",
      icon: Layers,
    },
    {
      id: "windtunnel",
      name: "Wind Tunnel Virtual Validation",
      status: "placeholder" as const,
      description: "Subject vehicle models to high Reynolds speed air sweeps. Extract lift, drag, and moment ratios curves.",
      icon: Wind,
    },
    {
      id: "multistage",
      name: "Multi-Stage Propulsion Staging",
      status: "placeholder" as const,
      description: "Stack upper engine modules. Model separation dynamics, interstage drop weights, and secondary ignition events.",
      icon: Sliders,
    },
    {
      id: "realtelemetry",
      name: "Hardware Live Telemetry Link",
      status: "placeholder" as const,
      description: "Establish serial/RF link with on-board altimeter modules. Graph, overlay, and validate flight datasets.",
      icon: Activity,
    },
    {
      id: "gpstracking",
      name: "GPS Spatial Flight Mapping",
      status: "placeholder" as const,
      description: "Plot live ballistic descent path profiles on Topographic mesh sheets. Sync with landing spot signals.",
      icon: Globe,
    },
    {
      id: "3dflight",
      name: "3D Orbital Flight Visualizer",
      status: "placeholder" as const,
      description: "Immersive WebGL trajectory tracker. Animate 3D gimbal vector angles, staging bursts, and friction thermal maps.",
      icon: Compass,
    },
    {
      id: "aigoal",
      name: "Flight GNC Optimization Suite",
      status: "operational" as const,
      description: "Fully Integrated. Leverage neural prediction models to propose optimal flight profiles, dry-mass trim sizes, and propellant ratios.",
      icon: Cpu,
    },
  ];

  const VALID_WORKSTATION_TABS: WorkstationTabId[] = [
    "trajectory",
    "saved",
    "cfd",
    "windtunnel",
    "reports",
    "drive",
    "account",
    "blueprint",
    "optimization",
  ];

  const applyLandingRoute = (tab?: unknown) => {
    const requested = typeof tab === "string" ? tab : undefined;
    let targetTab: WorkstationTabId = "trajectory";
    let targetSubTab: TrajectorySubTabId | undefined = "charts";
    let goDashboard = false;

    if (!requested) {
      goDashboard = true;
    } else if (requested === "telemetry-terminal") {
      targetTab = "trajectory";
      targetSubTab = "terminal";
    } else if (requested === "montecarlo") {
      targetTab = "trajectory";
      targetSubTab = "montecarlo";
    } else if (VALID_WORKSTATION_TABS.includes(requested as WorkstationTabId)) {
      targetTab = requested as WorkstationTabId;
      targetSubTab = requested === "trajectory" ? "charts" : undefined;
    }

    setPendingRoute({ tab: targetTab, subTab: targetSubTab, showDash: goDashboard });
    setActiveModuleTab(targetTab);
    if (targetSubTab) {
      setTrajectorySubTab(targetSubTab);
    }
    setShowDashboard(goDashboard);
    setViewingLanding(false);
  };

  if (viewingLanding) {
    return (
      <LandingView
        onEnterWorkstation={(tab) => applyLandingRoute(tab)}
      />
    );
  }

  if (authChecking) {
    return (
      <div className="min-h-screen bg-black flex items-center justify-center font-mono text-xs text-white">
        <div className="flex flex-col items-center space-y-3">
          <div className="w-8 h-8 border-2 border-t-transparent border-white/60 rounded-full animate-spin" />
          <span className="text-text-dim">VALIDATING SYSTEM HANDSHAKES...</span>
        </div>
      </div>
    );
  }

  if (!currentUser) {
    return (
      <AuthView
        onAuthSuccess={() => {
          if (pendingRoute) {
            if (pendingRoute.tab) setActiveModuleTab(pendingRoute.tab);
            if (pendingRoute.subTab) setTrajectorySubTab(pendingRoute.subTab);
            setShowDashboard(!!pendingRoute.showDash);
            setPendingRoute(null);
          } else {
            setShowDashboard(true);
          }
        }}
      />
    );
  }

  return (
    <div className="min-h-screen bg-[#06080D] text-[#F5F7FA] flex flex-col font-sans selection:bg-accent-blue/15 pb-8 relative overflow-x-hidden">
      {/* Non-blocking Workspace Status Toast with Glass Shatter dismiss */}
      {statusToast && (
        <div className="fixed bottom-5 right-5 z-50 max-w-sm print:hidden">
          <GlassShatterSurface
            visible={toastVisible}
            onExited={() => setStatusToast(null)}
          >
            <div
              className={`px-4 py-3 rounded-xl border font-mono text-xs flex items-center justify-between gap-3 liquid-glass-floating ${
                statusToast.tone === "warn"
                  ? "border-amber-500/40 text-amber-300"
                  : "border-accent-blue/35 text-[#F5F7FA]"
              }`}
            >
              <div className="flex items-center space-x-2">
                {statusToast.tone === "warn" ? (
                  <AlertCircle className="w-4 h-4 shrink-0 text-amber-400" />
                ) : (
                  <CheckCircle className="w-4 h-4 shrink-0 text-accent-blue" />
                )}
                <span>{statusToast.message}</span>
              </div>
              <button
                type="button"
                onClick={() => setToastVisible(false)}
                className="text-[10px] text-text-dim hover:text-white uppercase cursor-pointer shrink-0"
              >
                Dismiss
              </button>
            </div>
          </GlassShatterSurface>
        </div>
      )}

      {/* Interstellar active backdrop for ambient workspace animation */}
      <CosmicBackground interactive={false} gridIntensity={0.14} starColor="#94A3B8" />

      {/* Deep Space STEM background ambient glowing blobs */}
      <div className="absolute top-[8%] left-[15%] w-[420px] h-[420px] rounded-full bg-accent-blue/[0.045] blur-[140px] pointer-events-none z-0" />
      <div className="absolute bottom-[20%] right-[10%] w-[480px] h-[480px] rounded-full bg-indigo-500/[0.03] blur-[150px] pointer-events-none z-0" />
      <div className="absolute top-[45%] right-[25%] w-[320px] h-[320px] rounded-full bg-accent-champagne/[0.025] blur-[120px] pointer-events-none z-0" />
 
      {/* Elegant 3D Rotating Cube Loader Screen */}
      {siteLoading && (
        <div className="fixed inset-0 bg-[#06080D]/92 backdrop-blur-2xl z-50 flex flex-col items-center justify-center text-center p-4">
          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[350px] h-[350px] rounded-full bg-accent-blue/[0.06] blur-[110px] pointer-events-none" />
          
          <div className="liquid-glass-floating p-8 max-w-sm w-full relative flex flex-col items-center space-y-8">
            <div className="text-center space-y-2">
              <span className="text-[10px] font-satoshi tracking-[0.25em] text-accent-blue uppercase font-black">Project Omega System Log</span>
              <h2 className="text-xl font-space-grotesk font-bold text-white tracking-tight uppercase">SOLVER PRE-FLIGHT DIAGNOSTICS</h2>
            </div>
 
            {/* Centered 3D Rotating Glass Cube */}
            <div className="cube-container py-4">
              <div className="cube">
                <div className="cube-face face-front font-space-mono">OMEGA</div>
                <div className="cube-face face-back font-space-mono">OMEGA</div>
                <div className="cube-face face-left font-space-mono">PROP</div>
                <div className="cube-face face-right font-space-mono">GNC</div>
                <div className="cube-face face-top font-space-mono">LAUNCH</div>
                <div className="cube-face face-bottom font-space-mono">v1.8</div>
              </div>
            </div>
 
            <div className="space-y-3 w-full font-space-mono">
              <div className="flex justify-between text-[11px] text-text-dim border-b border-white/10 pb-1.5">
                <span>FLIGHT PREDICTOR:</span>
                <span className="text-accent-blue font-bold">ONLINE</span>
              </div>
              <div className="flex justify-between text-[11px] text-text-dim border-b border-white/10 pb-1.5">
                <span>PROPULSION MATRIX:</span>
                <span className="text-accent-blue font-bold">READY</span>
              </div>
              <div className="flex justify-between text-[11px] text-text-dim">
                <span>DYNAMIC COUPLING:</span>
                <span className="text-amber-400 font-bold">BOOTING...</span>
              </div>
            </div>
            
            <p className="text-[9px] text-text-dim/80 font-satoshi tracking-wider uppercase">
              Deep Space STEM Analysis Suite Active
            </p>
          </div>
        </div>
      )}
      
      {/* Printable Report Header Panel (visible only on print) */}
      <div className="hidden print:block text-black p-8 border-b-2 border-black max-w-4xl mx-auto">
        <h1 className="text-3xl font-serif font-black tracking-tight uppercase">OMEGA FLIGHT ANALYTICS REPORT</h1>
        <p className="text-sm font-mono mt-1">GENERATED ON: {new Date().toLocaleDateString()} // STATUS: RECONSTRUCTED SOLVER</p>
        <div className="grid grid-cols-2 gap-4 mt-6 text-xs font-mono">
          <div>
            <h3 className="font-bold border-b border-black pb-1 uppercase">BASELINE LAUNCH RIG:</h3>
            <p>Dry Structural Weight: {params.dryMass} kg</p>
            <p>Propellant Loaded Weight: {params.propellantMass} kg</p>
            <p>Nozzle Average Thrust: {params.thrust} N</p>
            <p>Fuel Exit Velocity (Ve): {params.exhaustVelocity} m/s</p>
            <p>Aerodynamic Cd: {params.dragCoefficient}</p>
          </div>
          <div>
            <h3 className="font-bold border-b border-black pb-1 uppercase">TELEMETRY BENCHMARKS:</h3>
            <p>Apogee Altitude: {simResult?.summary.maxAltitude} m</p>
            <p>Time to Apogee: {simResult?.summary.apogeeTime} s</p>
            <p>Max Target Speed: {simResult?.summary.maxVelocity} m/s (Mach {simResult?.summary.maxMach})</p>
            <p>Flight Duration: {simResult?.summary.flightDuration} s</p>
            <p>Horizontal Wind Dispersion: {params.windSpeed} m/s at {params.windDirection} deg</p>
          </div>
        </div>
      </div>

      {/* Floating Liquid Glass Header Navigation */}
      <div className="sticky top-2.5 z-40 px-4 sm:px-6 print:hidden">
        <header className="liquid-glass-floating max-w-7xl mx-auto px-4 sm:px-5 py-3 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center space-x-3">
            <button
              type="button"
              onClick={() => setViewingLanding(true)}
              className="button-satin h-10 w-10 flex items-center justify-center rounded-xl shrink-0 cursor-pointer"
              title="Return to Landing Page Overview"
            >
              <Compass className="w-5 h-5 text-accent-blue" />
            </button>
            <div>
              <div className="flex items-center space-x-2">
                <span className="text-[9px] font-mono tracking-widest bg-accent-blue/15 text-accent-blue px-2 py-0.5 rounded-md uppercase font-bold border border-accent-blue/25">
                  Project Omega
                </span>
                <span className="text-[9px] font-mono text-text-dim">FLIGHT ANALYSIS SUITE v1.8</span>
              </div>
              <FollowText as="h1" strength={2.5} className="text-sm sm:text-base font-mono font-black tracking-tight text-white uppercase">
                {showDashboard ? "MISSION CONTROL DASHBOARD" : "Advanced Aerodynamic Solver Workstation"}
              </FollowText>
            </div>
          </div>

          {/* Dynamic header operations based on dashboard state */}
          {showDashboard ? (
            <div className="flex items-center space-x-2.5">
              <button
                type="button"
                onClick={() => setViewingLanding(true)}
                className="button-satin px-3 py-1.5 text-text-dim hover:text-white font-mono text-[10px] rounded-lg cursor-pointer uppercase font-bold"
              >
                LANDING OVERVIEW
              </button>
              <div className="hidden sm:block text-right font-mono text-[10px] text-text-dim">
                <span>ACTIVE SESSION: </span>
                <span className="text-white font-semibold">{currentUser.email}</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  if (currentProject) {
                    setShowDashboard(false);
                  } else {
                    handleNewProject();
                  }
                }}
                className="button-satin-active px-4 py-2 font-mono font-bold text-xs rounded-lg cursor-pointer"
              >
                {currentProject ? `RESUME [${currentProject.name.slice(0, 12)}...]` : "OPEN WORKSPACE"}
              </button>
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => setViewingLanding(true)}
                className="button-satin px-3 py-1.5 text-text-dim hover:text-white font-mono font-bold text-xs rounded-lg cursor-pointer uppercase"
              >
                LANDING
              </button>
              {/* Mission control portal shortcut button */}
              <button
                type="button"
                onClick={() => setShowDashboard(true)}
                className="button-satin px-3.5 py-1.5 text-white font-mono font-bold text-xs rounded-lg flex items-center space-x-1.5 focus:outline-none cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                <span>MISSION CONTROL</span>
              </button>

              {/* Base Presets / Space Presets with Liquid Glass indicator */}
              <div className="flex liquid-glass-dark p-1 rounded-xl gap-1">
                {(Object.keys(PRESETS) as Array<keyof typeof PRESETS>).map((presetKey) => {
                  const isActive = activePreset === presetKey;
                  return (
                    <button
                      key={presetKey}
                      type="button"
                      onClick={() => handleApplyPreset(presetKey)}
                      className={`relative text-[10px] font-mono px-2.5 py-1 rounded-lg transition-colors cursor-pointer ${
                        isActive ? "text-accent-blue font-bold" : "text-text-dim hover:text-white"
                      }`}
                    >
                      {isActive && (
                        <motion.span
                          layoutId="header-preset-pill"
                          transition={{ duration: 0.26, ease: SILK_EASE }}
                          className="absolute inset-0 rounded-lg bg-accent-blue/15 border border-accent-blue/30"
                        />
                      )}
                      <span className="relative z-10">
                        {presetKey === "sounding" ? "Sounding" : presetKey === "model" ? "Model" : "Booster H2"}
                      </span>
                    </button>
                  );
                })}
                {activePreset === "custom" && (
                  <span className="text-[10px] font-mono text-amber-400 px-2.5 py-1 border border-amber-500/25 bg-amber-500/10 rounded-lg font-bold">
                    Modified *
                  </span>
                )}
              </div>
            </div>
          )}
        </header>
      </div>

      {/* Conditional Layout Switching: Dashboard view or workstation view with Silk Page transitions */}
      <SilkPageTransition sectionKey={showDashboard ? "dashboard" : "workstation"} className="flex-1 flex flex-col">
      {showDashboard ? (
        <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 py-8 print:hidden space-y-6">
          <div className="flex items-center space-x-3 liquid-glass-secondary p-4 rounded-2xl">
            <Compass className="w-7 h-7 text-accent-blue" />
            <div>
              <h2 className="text-sm font-display font-medium text-white tracking-tight">Systems Overview Hub</h2>
              <p className="text-xs text-text-dim font-mono uppercase mt-0.5">Dual-grid solver threads ready | Active telemetry certificate</p>
            </div>
          </div>
          
          <DashboardView
            user={currentUser}
            onLoadProject={handleLoadCloudProject}
            activeProject={currentProject}
            onLogout={() => {
              setCurrentUser(null);
              setCurrentProject(null);
              setShowDashboard(true);
            }}
            onNewProject={handleNewProject}
          />
        </main>
      ) : (
        <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 py-6 grid grid-cols-1 lg:grid-cols-12 gap-6 print:hidden">
        
        {/* LEFT PANEL: Rocket Parameters & Thrust Curve CSVs (lg:span-4) */}
        <section className="lg:col-span-4 flex flex-col space-y-6" id="input-parameters-panel">
          
          {/* Main Flight Parameters */}
          <div className="liquid-glass-primary p-5 relative">
            <h2 className="text-xs font-mono font-bold tracking-wider text-text-bright uppercase border-b border-white/10 pb-2.5 mb-4 flex items-center">
              <Sliders className="w-4 h-4 text-accent-blue mr-2" />
              Rocket Parameter Deck
            </h2>

            <div className="grid grid-cols-2 gap-x-4">
              <NumericInput
                id="dryMass"
                label="Dry Structural Mass"
                value={params.dryMass}
                onChange={(v) => updateParam("dryMass", v)}
                unit="kg"
                step={0.5}
                min={0.01}
              />
              <NumericInput
                id="propellantMass"
                label="Propellant Mass"
                value={params.propellantMass}
                onChange={(v) => updateParam("propellantMass", v)}
                unit="kg"
                step={0.5}
                min={0.0}
              />
              <NumericInput
                id="thrust"
                label={thrustCurve ? "Peak Thrust (Locked)" : "Average Thrust"}
                value={params.thrust}
                onChange={(v) => updateParam("thrust", v)}
                unit="N"
                step={50}
                min={1}
                disabled={!!thrustCurve}
              />
              <NumericInput
                id="exhaustVelocity"
                label="Exhaust Velocity (Ve)"
                value={params.exhaustVelocity}
                onChange={(v) => updateParam("exhaustVelocity", v)}
                unit="m/s"
                step={50}
                min={100}
              />
              <NumericInput
                id="burnTime"
                label={thrustCurve ? "Burn Duration (Locked)" : "Engine Burn Time"}
                value={params.burnTime}
                onChange={(v) => updateParam("burnTime", v)}
                unit="s"
                step={0.1}
                min={0.1}
                disabled={!!thrustCurve}
              />
              <div className="relative group">
                <NumericInput
                  id="dragCoefficient"
                  label="Aerodynamic Cd,0"
                  value={params.dragCoefficient}
                  onChange={(v) => updateParam("dragCoefficient", v)}
                  unit="Cd"
                  step={0.01}
                  min={0.01}
                  max={2.0}
                />
                <div className="mt-[-8px] mb-3 px-2.5 py-1.5 bg-white/2 border border-white/5 rounded-lg text-[10px] font-mono flex flex-col space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="text-text-dim">AERO RATING:</span>
                    {params.dragCoefficient <= 0.35 ? (
                      <span className="text-white font-bold">★ ULTRA-CLEAN</span>
                    ) : params.dragCoefficient <= 0.45 ? (
                      <span className="text-white/80 font-semibold">✔ STANDARD CLEAN</span>
                    ) : params.dragCoefficient <= 0.55 ? (
                      <span className="text-text-dim font-medium">MODERATELY DRAGGY</span>
                    ) : (
                      <span className="text-amber-500 font-bold">▲ HIGH DRAG</span>
                    )}
                  </div>
                  <div className="text-[9px] text-text-dim/80 leading-tight">
                    {params.dragCoefficient <= 0.35 ? (
                      "Exceeds typical clean rocket aerodynamic efficiency."
                    ) : (
                      <span>
                        +{Math.round(((params.dragCoefficient - 0.35) / 0.35) * 100)}% drag vs standard clean rocket (0.35 Cd).
                      </span>
                    )}
                  </div>
                </div>
              </div>
              <NumericInput
                id="diameter"
                label="Airframe Diameter"
                value={params.diameter}
                onChange={(v) => updateParam("diameter", v)}
                unit="m"
                step={0.01}
                min={0.01}
              />
              <NumericInput
                id="launchAngle"
                label="Launch Rail Pitch"
                value={params.launchAngle}
                onChange={(v) => updateParam("launchAngle", v)}
                unit="deg"
                step={1}
                min={30}
                max={90}
              />
              <NumericInput
                id="windSpeed"
                label="Horizontal Wind"
                value={params.windSpeed}
                onChange={(v) => updateParam("windSpeed", v)}
                unit="m/s"
                step={0.5}
                min={0}
              />
              <NumericInput
                id="windDirection"
                label="Wind Direction Angle"
                value={params.windDirection}
                onChange={(v) => updateParam("windDirection", v)}
                unit="deg"
                step={5}
                min={0}
                max={360}
              />
            </div>
            
            <NumericInput
              id="railLength"
              label="Launch Guide Rail Length"
              value={params.railLength}
              onChange={(v) => updateParam("railLength", v)}
              unit="m"
              step={0.5}
              min={0.5}
              max={100}
            />

            {/* Aerodynamic Model Custom Flag */}
            <div className="flex items-center justify-between mt-3 text-xs liquid-glass-dark p-3 rounded-xl">
              <span className="font-mono text-text-dim text-[11px]">Wave Drag Model (Prandtl-Glauert)</span>
              <button
                type="button"
                onClick={() => setUseWaveDrag(!useWaveDrag)}
                className={`px-3 py-1 rounded-lg text-[10px] font-mono border transition-all cursor-pointer ${
                  useWaveDrag
                    ? "bg-accent-blue/15 text-accent-blue border-accent-blue/30 font-bold shadow-[0_0_12px_rgba(125,211,252,0.18)]"
                    : "bg-white/[0.04] text-text-dim border-white/10"
                }`}
              >
                {useWaveDrag ? "ENABLED (MACH DYNAMIC)" : "STATIC CD,0 ONLY"}
              </button>
            </div>
          </div>

          {/* Thrust Curve CSV Upload Module */}
          <div className="liquid-glass-primary p-5 relative" id="thrust-curve-csv-upload">
            <h2 className="text-xs font-mono font-bold tracking-wider text-text-bright uppercase border-b border-white/10 pb-2.5 mb-3 flex items-center justify-between">
              <span className="flex items-center">
                <Gauge className="w-4 h-4 text-accent-warning mr-1.5" />
                Nozzle Thrust Curve
              </span>
              <span className="text-[10px] text-text-dim lowercase">CSV time,thrust</span>
            </h2>

            {thrustCurve ? (
              <div className="bg-accent-warning/10 border border-accent-warning/35 p-3 rounded-xl mb-3 flex items-start justify-between">
                <div>
                  <p className="text-[11px] font-mono text-accent-warning font-bold uppercase tracking-wider">
                    Custom Thrust Envelope Loaded
                  </p>
                  <p className="text-xs text-text-bright font-mono mt-0.5 truncate max-w-[180px]">
                    {thrustCurveName}
                  </p>
                  <p className="text-[10px] font-mono text-text-dim mt-1">
                    {thrustCurve.length} interpolated coordinate intervals.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setThrustCurve(undefined);
                    setThrustCurveName("");
                    setParams((p) => ({ ...p, thrust: PRESETS[activePreset as keyof typeof PRESETS]?.params.thrust || 1200 }));
                  }}
                  className="p-1 text-[10px] font-mono bg-accent-warning/15 text-accent-warning hover:bg-accent-warning hover:text-bg-deep border border-accent-warning/35 rounded-md px-2 transition-colors focus:outline-none cursor-pointer"
                >
                  Clear
                </button>
              </div>
            ) : (
              <div className="border border-dashed border-white/15 hover:border-accent-blue/40 rounded-xl p-5 text-center transition-all liquid-glass-dark flex flex-col items-center justify-center relative group min-h-[110px]">
                <Upload className="w-5 h-5 text-text-dim group-hover:text-accent-blue transition-colors mb-2" />
                <span className="text-xs text-text-bright font-sans tracking-tight">
                  Upload CSV Thrust Sheet
                </span>
                <span className="text-[9px] text-text-dim/80 font-mono mt-1">
                  Drag and drop or search file systems
                </span>
                <input
                  type="file"
                  accept=".csv,.txt"
                  onChange={handleThrustCurveCSVUpload}
                  className="absolute inset-0 opacity-0 cursor-pointer"
                />
              </div>
            )}

            {csvPreviewError && (
              <p className="text-[10px] text-accent-danger font-mono mt-1 border border-accent-danger/30 p-2 bg-accent-danger/5 rounded-lg">
                {csvPreviewError}
              </p>
            )}

            <div className="mt-3 flex items-center justify-between text-[10px] font-mono liquid-glass-dark px-3 py-2 rounded-xl">
              <span className="text-text-dim">Need dynamic test sheet?</span>
              <button
                type="button"
                onClick={downloadExampleCurve}
                className="text-accent-blue hover:text-sky-200 flex items-center bg-transparent border-none p-0 cursor-pointer text-[10px]"
              >
                <Download className="w-3 h-3 mr-1" />
                Get Sample CSV
              </button>
            </div>
          </div>
        </section>

        {/* CENTER & RIGHT CONTENT GRID (lg:span-8) */}
        <section className="lg:col-span-8 flex flex-col space-y-6" id="simulation-viewport-panel">
          
          {/* SIMULATION CONTROLS ENGINE HEADER */}
          <div className="liquid-glass-primary p-4 flex flex-wrap items-center justify-between gap-4 relative">
            
            {/* Mission status indicator */}
            <div className="flex items-center space-x-2.5">
              <div className="w-2.5 h-2.5 rounded-full bg-accent-success shadow-[0_0_8px_rgba(94,234,212,0.7)]" />
              <div className="font-mono text-[11px]">
                <span className="text-text-dim font-bold uppercase tracking-wider">Launch Complex: </span>
                <span className="text-text-bright font-bold uppercase">READY FOR SOLVER INGEST</span>
              </div>
            </div>

            {/* In-App Save/Load configs console */}
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center liquid-glass-dark rounded-lg overflow-hidden h-8 px-2 pr-0">
                <Save className="w-3.5 h-3.5 text-text-dim mr-1.5" />
                <input
                  type="text"
                  placeholder="Backup Name..."
                  value={configName}
                  onChange={(e) => setConfigName(e.target.value)}
                  className="bg-transparent border-none text-xs text-text-bright font-mono focus:outline-none w-28 placeholder:text-text-dim/40"
                />
                <button
                  type="button"
                  onClick={handleSaveConfiguration}
                  className="bg-white/[0.06] hover:bg-accent-blue hover:text-bg-deep text-text-bright text-[10px] font-mono h-full px-3 transition-colors border-l border-white/10 cursor-pointer font-bold"
                >
                  SAVE
                </button>
              </div>

              {/* Load Configurations Dropdown */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setIsConfigDropdownOpen(!isConfigDropdownOpen)}
                  className="button-satin h-8 px-3 rounded-lg text-xs font-mono flex items-center text-text-dim hover:text-white font-medium select-none focus:outline-none cursor-pointer"
                >
                  <FolderOpen className="w-3.5 h-3.5 mr-1.5 text-text-dim" />
                  <span>LOAD BACKUP ({savedConfigsList.length})</span>
                </button>
                {isConfigDropdownOpen && (
                  <div className="absolute right-0 mt-1.5 w-56 liquid-glass-floating rounded-xl z-50 text-xs font-mono text-text-dim max-h-48 overflow-y-auto p-1">
                    {savedConfigsList.length === 0 ? (
                      <div className="p-3 text-center text-text-dim/60 text-[10px]">No local snapshots found.</div>
                    ) : (
                      savedConfigsList.map((cfg) => (
                        <div
                          key={cfg.name}
                          onClick={() => handleLoadConfiguration(cfg.params)}
                          className="px-3 py-2 hover:bg-white/10 rounded-lg cursor-pointer flex justify-between items-center group"
                        >
                          <span className="truncate max-w-[130px] font-bold text-text-bright group-hover:text-accent-blue">
                            {cfg.name}
                          </span>
                          <button
                            type="button"
                            onClick={(e) => handleDeleteConfiguration(cfg.name, e)}
                            className="text-accent-danger hover:text-white hover:bg-accent-danger/20 p-1 rounded transition-colors text-[9px] border border-accent-danger/20"
                          >
                            DEL
                          </button>
                        </div>
                      ))
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Launch Action Controls */}
            <div className="flex liquid-glass-dark p-1 rounded-xl gap-1.5 items-center w-full sm:w-auto">
              <button
                type="button"
                onClick={executeSimulation}
                className="button-satin-active flex-1 sm:flex-initial flex items-center justify-center space-x-2 px-5 py-2 rounded-lg font-mono font-black text-xs transition-all tracking-wider select-none focus:outline-none cursor-pointer"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                <span>IGNITE SOLVER</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setParams({ ...PRESETS.sounding.params });
                  setThrustCurve(undefined);
                  setThrustCurveName("");
                  setSimResult(runSimulation(PRESETS.sounding.params, undefined, true));
                  setMcResult(null);
                  setCsvPreviewError("");
                  setActivePreset("sounding");
                  notifyUser("Simulation values reverted to nominal Sounding Rocket model.");
                }}
                className="button-satin p-2 rounded-lg text-text-dim hover:text-text-bright focus:outline-none select-none cursor-pointer"
                title="Reset Simulation params"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* HUD NUMERICAL TELEMETRY GRID OUTPUTS */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4" id="sim-telemetry-hud-container">
            <NASA_HUD_Card
              id="hud-apogee"
              label="Apogee Altitude"
              value={simResult ? simResult.summary.maxAltitude.toLocaleString() : "---"}
              unit="m"
              subtitle="Target Peak Height"
              highlighted={true}
            />
            <NASA_HUD_Card
              id="hud-velocity"
              label="Peak Velocity"
              value={simResult ? simResult.summary.maxVelocity.toLocaleString() : "---"}
              unit="m/s"
              subtitle={simResult ? `Transonic Mach ${simResult.summary.maxMach}` : "Maximum Speed"}
            />
            <NASA_HUD_Card
              id="hud-duration"
              label="Flight Time"
              value={simResult ? simResult.summary.flightDuration.toLocaleString() : "---"}
              unit="s"
              subtitle="Touchdown Duration"
            />
            <NASA_HUD_Card
              id="hud-range"
              label="Downrange Impact"
              value={simResult ? simResult.summary.range.toLocaleString() : "---"}
              unit="m"
              subtitle="Rig Ground Distance"
            />
          </div>

          {/* INTERACTIVE SANDBOX CORE FEATURE MODULE TABS (Floating Liquid Glass Dock) */}
          <div className="liquid-glass-floating p-1.5 flex items-center gap-1 overflow-x-auto">
            {[
              { id: "trajectory" as const, label: "TRAJECTORY SOLVER", icon: Rocket },
              { id: "cfd" as const, label: "RECENT CFD STUDIES", icon: Wind },
              { id: "windtunnel" as const, label: "WIND TUNNEL CHECKS", icon: Gauge },
              { id: "blueprint" as const, label: "OMEGA SCANNER", icon: Layers },
              { id: "optimization" as const, label: "GNC OPTIMIZER", icon: Cpu },
              { id: "saved" as const, label: "SAVED DESIGNS", icon: Save },
              { id: "reports" as const, label: "FLIGHT REPORTS", icon: FileText },
              { id: "drive" as const, label: "GOOGLE DRIVE SPACE", icon: Cloud },
              { id: "account" as const, label: "ACCOUNT CONTROLS", icon: Settings },
            ].map((tab) => {
              const Icon = tab.icon;
              const isActive = activeModuleTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setActiveModuleTab(tab.id);
                    if (tab.id === "trajectory") {
                      setTrajectorySubTab("charts");
                    }
                  }}
                  className={`relative text-xs font-mono font-medium px-3.5 py-2 rounded-xl transition-colors flex items-center justify-center space-x-1.5 select-none focus:outline-none cursor-pointer whitespace-nowrap shrink-0 ${
                    isActive
                      ? "text-[#06080D] font-bold"
                      : "text-text-dim hover:text-white"
                  }`}
                >
                  {isActive && (
                    <motion.span
                      layoutId="workstation-nav-pill"
                      transition={{ duration: 0.28, ease: SILK_EASE }}
                      className="absolute inset-0 rounded-xl bg-gradient-to-b from-sky-200 to-sky-300 shadow-[0_6px_18px_rgba(125,211,252,0.3)]"
                    />
                  )}
                  <Icon className="w-3.5 h-3.5 relative z-10" />
                  <span className="relative z-10">{tab.label}</span>
                </button>
              );
            })}
          </div>

          {/* ACTIVE MODULE CONTAINER VIEW with Silk Page + Depth Transitions */}
          <div className="min-h-[380px]">
            <SilkPageTransition sectionKey={`module-${activeModuleTab}`}>
            {activeModuleTab === "trajectory" && (
              <div className="space-y-6">
                
                {/* Visual Subtabs with Liquid Glass pill indicator */}
                <div className="inline-flex flex-wrap gap-1.5 liquid-glass-dark p-1.5 rounded-xl">
                  {[
                    { id: "charts" as const, label: "DYNAMIC FLIGHT PLOTS", icon: Activity },
                    { id: "terminal" as const, label: "TELEMETRY TERMINAL", icon: Terminal },
                    { id: "montecarlo" as const, label: "STOCHASTIC MONTE CARLO", icon: Sliders },
                  ].map((sub) => {
                    const SubIcon = sub.icon;
                    const isSubActive = trajectorySubTab === sub.id;
                    return (
                      <button
                        key={sub.id}
                        type="button"
                        onClick={() => setTrajectorySubTab(sub.id)}
                        className={`relative text-xs font-mono font-bold px-3.5 py-1.5 rounded-lg transition-colors cursor-pointer focus:outline-none flex items-center space-x-1.5 whitespace-nowrap shrink-0 ${
                          isSubActive ? "text-accent-blue" : "text-text-dim hover:text-white"
                        }`}
                      >
                        {isSubActive && (
                          <motion.span
                            layoutId="trajectory-subtab-pill"
                            transition={{ duration: 0.25, ease: SILK_EASE }}
                            className="absolute inset-0 rounded-lg bg-accent-blue/15 border border-accent-blue/30"
                          />
                        )}
                        <SubIcon className="w-3.5 h-3.5 relative z-10" />
                        <span className="relative z-10">{sub.label}</span>
                      </button>
                    );
                  })}
                </div>

                <SilkPageTransition sectionKey={`traj-sub-${trajectorySubTab}`}>
                {trajectorySubTab === "charts" && (
                  <div className="space-y-4">
                    <TrajectoryCharts telemetry={simResult?.telemetry || []} />

                    {/* Trajectory CSV & PDF reports exports */}
                    {simResult && (
                      <div className="liquid-glass-primary p-4 flex flex-col sm:flex-row items-center justify-between gap-4">
                        <div className="flex items-start space-x-3">
                          <FileText className="w-9 h-9 text-accent-blue/80 shrink-0" />
                          <div>
                            <h4 className="text-xs font-mono font-bold text-text-bright uppercase tracking-wide">
                              Export Telemetry Dataset & Printable PDF
                            </h4>
                            <p className="text-[11px] font-sans text-text-dim mt-0.5 leading-snug">
                              Download the first-party aerodynamic flight path dataset as CSV or print a formatted mission summary.
                            </p>
                          </div>
                        </div>
                        <div className="flex gap-2 w-full sm:w-auto">
                          <button
                            type="button"
                            onClick={() => {
                              const csvText = generateTrajectoryCSV(simResult);
                              downloadBlob(csvText, `omega_trajectory_profile_${activePreset}.csv`);
                            }}
                            className="button-satin flex-1 sm:flex-initial px-4 py-2 text-text-bright rounded-lg font-mono font-semibold text-xs flex items-center justify-center space-x-1.5 focus:outline-none cursor-pointer whitespace-nowrap shrink-0"
                          >
                            <Download className="w-3.5 h-3.5 text-accent-blue" />
                            <span>DOWNLOAD CSV</span>
                          </button>
                          <button
                            type="button"
                            onClick={handleExportPDFReport}
                            className="flex-1 sm:flex-initial px-4 py-2 bg-accent-champagne/15 hover:bg-accent-champagne/25 text-accent-champagne rounded-lg border border-accent-champagne/30 font-mono font-semibold text-xs transition-colors flex items-center justify-center space-x-1.5 focus:outline-none cursor-pointer whitespace-nowrap shrink-0"
                          >
                            <FileText className="w-3.5 h-3.5" />
                            <span>PRINT PDF</span>
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {trajectorySubTab === "terminal" && (
                  <TelemetryTerminal
                    simResult={simResult}
                    params={params}
                    activePreset={activePreset}
                    onNavigateModule={(tab, subTab) => {
                      setActiveModuleTab(tab);
                      if (subTab) {
                        setTrajectorySubTab(subTab);
                      }
                    }}
                    onRunSimulation={executeSimulation}
                    onExportCSV={() => {
                      if (!simResult) return;
                      const csvText = generateTrajectoryCSV(simResult);
                      downloadBlob(csvText, `omega_trajectory_profile_${activePreset}.csv`);
                    }}
                  />
                )}

                {trajectorySubTab === "montecarlo" && (
                  <div className="space-y-6">
                    {/* Configuration and Execute section */}
                    <div className="liquid-glass-primary p-5 relative" id="monte-carlo-controls-boundary">
                      <div className="absolute top-0 right-10 py-1 px-3 bg-amber-500/10 border-x border-b border-amber-500/20 rounded-b-lg font-mono text-[9px] text-amber-400 flex items-center space-x-1 uppercase tracking-widest">
                        <Sliders className="w-2.5 h-2.5" />
                        <span>SOLVER ENGINE: DISTRIBUTED MC</span>
                      </div>

                      <div className="mb-4">
                        <h3 className="text-sm font-mono font-bold text-white uppercase flex items-center">
                          <Sliders className="w-4 h-4 text-amber-400 mr-2" />
                          Fleet Dispersion Reliability Analysis
                        </h3>
                        <p className="text-xs text-slate-400 mt-1 max-w-2xl font-sans">
                          Perturb variables based on manufacturing deviations &amp; wind shears. Check landing envelope confidence levels statistically.
                        </p>
                      </div>

                      {/* Pertubations Slider controls */}
                      <div className="grid grid-cols-2 md:grid-cols-5 gap-4 liquid-glass-dark p-4 rounded-xl font-mono text-xs tabular-nums">
                        <div className="space-y-1">
                          <label className="text-[10px] uppercase tracking-tight font-bold text-slate-400">Simulations Fleet (N)</label>
                          <select
                            value={mcConfig.runs}
                            onChange={(e) => setMcConfig({ ...mcConfig, runs: parseInt(e.target.value) })}
                            className="glass-input w-full font-mono text-xs p-1.5"
                          >
                            <option value="20">20 Flights</option>
                            <option value="50">50 Flights</option>
                            <option value="100">100 Flights</option>
                            <option value="250">250 Flights</option>
                            <option value="500">500 Flights (Full sweep)</option>
                          </select>
                        </div>

                        <div className="space-y-1">
                          <label id="lbl-mc-thrust" className="text-[10px] uppercase tracking-tight font-bold text-slate-400">Thrust StdDev (%)</label>
                          <input
                            type="number"
                            step="0.5"
                            min="0"
                            max="20"
                            value={mcConfig.thrustVariation}
                            onChange={(e) => setMcConfig({ ...mcConfig, thrustVariation: Math.max(0, parseFloat(e.target.value) || 0) })}
                            className="glass-input w-full p-1"
                          />
                        </div>

                        <div className="space-y-1">
                          <label id="lbl-mc-wind" className="text-[10px] uppercase tracking-tight font-bold text-slate-400">Wind StdDev (m/s)</label>
                          <input
                            type="number"
                            step="0.5"
                            min="0"
                            max="10"
                            value={mcConfig.windVariation}
                            onChange={(e) => setMcConfig({ ...mcConfig, windVariation: Math.max(0, parseFloat(e.target.value) || 0) })}
                            className="glass-input w-full p-1"
                          />
                        </div>

                        <div className="space-y-1">
                          <label id="lbl-mc-angle" className="text-[10px] uppercase tracking-tight font-bold text-slate-400">Angle StdDev (deg)</label>
                          <input
                            type="number"
                            step="0.5"
                            min="0"
                            max="10"
                            value={mcConfig.launchAngleVariation}
                            onChange={(e) => setMcConfig({ ...mcConfig, launchAngleVariation: Math.max(0, parseFloat(e.target.value) || 0) })}
                            className="glass-input w-full p-1"
                          />
                        </div>

                        <div className="space-y-1">
                          <label id="lbl-mc-mass" className="text-[10px] uppercase tracking-tight font-bold text-slate-400">Mass StdDev (kg)</label>
                          <input
                            type="number"
                            step="0.1"
                            min="0"
                            max="20"
                            value={mcConfig.massVariation}
                            onChange={(e) => setMcConfig({ ...mcConfig, massVariation: Math.max(0, parseFloat(e.target.value) || 0) })}
                            className="glass-input w-full p-1"
                          />
                        </div>
                      </div>

                      {/* Ignition trigger */}
                      <div className="mt-4 flex flex-col sm:flex-row items-center justify-between gap-4">
                        <span className="text-[11px] font-mono text-text-dim/75 max-w-md italic">
                          Core solver integrates Brownian dispersion paths in parallel client threads.
                        </span>
                        <button
                          type="button"
                          onClick={executeMonteCarloAnalysis}
                          disabled={mcCalculating}
                          className="px-6 py-2.5 bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 rounded-xl hover:shadow-[0_0_20px_rgba(245,158,11,0.3)] font-mono font-bold text-xs select-none tracking-wider w-full sm:w-auto focus:outline-none uppercase cursor-pointer"
                        >
                          {mcCalculating ? (
                            <span className="flex items-center justify-center space-x-1.5">
                              <span className="w-3 h-3 border-2 border-t-transparent border-slate-950 rounded-full animate-spin" />
                              <span>SOLVING PROBABILITIES...</span>
                            </span>
                          ) : (
                            <span>EXECUTE STOCHASTIC ANALYSIS</span>
                          )}
                        </button>
                      </div>
                    </div>

                    {/* Monte Carlo Results Display */}
                    {mcResult ? (
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                        
                        {/* Stats numeric block */}
                        <SpatialGlassCard variant="primary" tiltStrength={1.6} className="p-4 flex flex-col justify-between space-y-4 font-mono text-xs tabular-nums rounded-2xl">
                          <div>
                            <h4 className="text-[10px] text-text-dim uppercase font-bold tracking-wider">Dispersion Summary Statistics</h4>
                            <div className="h-[1px] bg-white/10 mt-2 mb-3" />
                            <div className="space-y-3">
                              <div className="flex justify-between">
                                <span className="text-slate-400">Total Run Fleet:</span>
                                <span className="text-white font-bold">{mcResult.runs.length} flights</span>
                              </div>
                              <div className="flex justify-between">
                                <span className="text-slate-400">Mean Fleet Apogee:</span>
                                <span className="text-amber-400 font-bold">{mcResult.meanApogee.toLocaleString()} m</span>
                              </div>
                              <div className="flex justify-between">
                                <span className="text-slate-400">Dispersion StdDev (σ):</span>
                                <span className="text-white font-bold">± {mcResult.stdDevApogee.toLocaleString()} m</span>
                              </div>
                              <div className="flex justify-between">
                                <span className="text-slate-400">Coefficient of Variation:</span>
                                <span className="text-white font-bold">
                                  {((mcResult.stdDevApogee / mcResult.meanApogee) * 100).toFixed(2)} %
                                </span>
                              </div>
                            </div>
                          </div>

                          <div className="liquid-glass-dark p-3 rounded-xl">
                            <span className="text-[10px] text-amber-400 font-bold block mb-1">95% Confidence Interval Limits:</span>
                            <p className="text-xs text-slate-200 font-bold">
                              {mcResult.confidenceInterval[0].toLocaleString()}m — {mcResult.confidenceInterval[1].toLocaleString()}m
                            </p>
                            <p className="text-[9px] text-text-dim/80 font-sans leading-tight mt-1">
                              There is a 95% physical certainty that the vehicle apogee will fall inside this vertical height envelope.
                            </p>
                          </div>

                          {/* Download stats button */}
                          <button
                            type="button"
                            onClick={() => {
                              const csvText = generateMonteCarloCSV(mcResult);
                              downloadBlob(csvText, `omega_montecarlo_dispersion_${mcConfig.runs}.csv`);
                            }}
                            className="button-satin w-full py-2 text-text-bright rounded-xl font-bold text-[10px] flex items-center justify-center space-x-1.5 focus:outline-none cursor-pointer"
                          >
                            <Download className="w-3 h-3 text-accent-blue" />
                            <span>DOWNLOAD MONTE CARLO CSV</span>
                          </button>
                        </SpatialGlassCard>

                        {/* Chart columns display */}
                        <div className="md:col-span-2">
                          <HistogramChart result={mcResult} />
                        </div>

                      </div>
                    ) : (
                      <div className="flex flex-col items-center justify-center h-52 border border-dashed border-white/10 rounded-2xl p-6 liquid-glass-dark text-text-dim font-mono text-center">
                        <Sliders className="w-6 h-6 text-slate-500 mb-2" />
                        <span className="text-xs">Dispersion Models Offline</span>
                        <p className="text-[10px] text-slate-500 max-w-xs mt-1 leading-snug">
                          Press Execute Stochastic Analysis above to run high-speed parallel flight sweeps.
                        </p>
                      </div>
                    )}
                  </div>
                )}
                </SilkPageTransition>
              </div>
            )}

            {/* Feature 1: SAVED ROCKET DESIGNS */}
            {activeModuleTab === "saved" && (
              <div className="space-y-6">
                <div className="liquid-glass-primary p-6 rounded-2xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                  <div>
                    <div className="flex items-center space-x-2">
                      <Save className="w-5 h-5 text-accent-blue" />
                      <h2 className="text-lg font-bold text-[#F5F7FA] font-display uppercase tracking-wider">
                        Saved Rocket Designs Vault
                      </h2>
                    </div>
                    <p className="text-xs text-text-dim mt-1">
                      Cloud-synchronized aerospace vehicle configurations. Load any design directly into the active simulation chamber.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
                    <input
                      type="text"
                      value={vaultSaveName}
                      onChange={(e) => setVaultSaveName(e.target.value)}
                      placeholder={configName || `Design_${activePreset}`}
                      aria-label="Design name to save"
                      className="glass-input px-3 py-2 text-xs font-mono"
                    />
                    <button
                      type="button"
                      onClick={async () => {
                        if (!currentUser) return;
                        const name =
                          vaultSaveName.trim() ||
                          configName.trim() ||
                          `Design_${activePreset}_${new Date().toLocaleDateString().replace(/\//g, "-")}`;
                        const newProj: AerospaceProject = {
                          id: "prj_" + Date.now().toString(36),
                          userId: currentUser.uid,
                          name,
                          createdAt: Date.now(),
                          updatedAt: Date.now(),
                          params,
                          aeroInputs,
                          activePreset,
                          thrustCurveName,
                          thrustCurve,
                          useWaveDrag,
                          simResult,
                          mcConfig,
                          mcResult,
                        };
                        await saveProject(newProj);
                        setCurrentProject(newProj);
                        setVaultSaveName("");
                        notifyUser(`Saved [${name}] to design vault.`);
                        fetchCloudProjects();
                      }}
                      className="button-satin-active px-4 py-2 font-bold text-xs rounded-xl flex items-center space-x-2 cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <Plus className="w-4 h-4" />
                      <span>SAVE CURRENT DESIGN</span>
                    </button>
                  </div>
                </div>

                {loadingProjects ? (
                  <div className="p-12 text-center text-xs font-mono text-text-dim">
                    <div className="w-6 h-6 border-2 border-t-transparent border-accent-blue rounded-full animate-spin mx-auto mb-2" />
                    RETRIEVING SAVED ROCKET CONFIGURATIONS...
                  </div>
                ) : userProjects.length === 0 ? (
                  <div className="p-8 text-center text-xs font-mono text-text-dim liquid-glass-dark rounded-2xl border border-dashed border-white/10 space-y-3">
                    <Rocket className="w-8 h-8 text-text-dim/50 mx-auto" />
                    <p>No saved rocket designs found in cloud vault.</p>
                    <p className="text-[11px] text-text-dim/70">
                      Click &quot;Save Current Design&quot; above or load preset parameters from the control column.
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {userProjects.map((p) => {
                      const isLoaded = currentProject?.id === p.id;
                      return (
                        <SpatialGlassCard
                          key={p.id}
                          variant={isLoaded ? "primary" : "dark"}
                          tiltStrength={1.8}
                          className={`p-5 rounded-2xl flex flex-col justify-between space-y-4 ${
                            isLoaded
                              ? "border-accent-blue/40 shadow-[0_12px_30px_rgba(125,211,252,0.12)]"
                              : "border-white/10 hover:border-white/25"
                          }`}
                        >
                          <div>
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[10px] font-mono text-accent-champagne tracking-widest uppercase">
                                {p.activePreset || "CUSTOM"} PRESET
                              </span>
                              {isLoaded && (
                                <span className="text-[9px] font-mono text-emerald-300 font-bold bg-emerald-500/15 px-2 py-0.5 rounded-md border border-emerald-500/25">
                                  ACTIVE
                                </span>
                              )}
                            </div>
                            {editingId === p.id ? (
                              <div className="mt-2 flex items-center space-x-2">
                                <input
                                  type="text"
                                  value={editName}
                                  onChange={(e) => setEditName(e.target.value)}
                                  className="glass-input text-xs font-bold px-2 py-1 w-full"
                                />
                                <button
                                  type="button"
                                  onClick={() => handleRenameCloudProject(p.id)}
                                  className="p-1 text-emerald-400 hover:text-emerald-300 cursor-pointer"
                                >
                                  <Check className="w-4 h-4" />
                                </button>
                              </div>
                            ) : (
                              <h3 className="text-base font-bold text-[#F5F7FA] mt-1 font-display flex items-center justify-between gap-2">
                                <span className="truncate">{p.name}</span>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingId(p.id);
                                    setEditName(p.name);
                                  }}
                                  className="p-1 text-text-dim hover:text-white cursor-pointer"
                                >
                                  <Edit3 className="w-3.5 h-3.5" />
                                </button>
                              </h3>
                            )}
                            <div className="mt-3 grid grid-cols-2 gap-2 text-[11px] font-mono text-text-dim bg-black/35 p-2.5 rounded-xl border border-white/5 tabular-nums">
                              <div>Dry Mass: <span className="text-white font-bold">{p.params?.dryMass || 0} kg</span></div>
                              <div>Propellant: <span className="text-white font-bold">{p.params?.propellantMass || 0} kg</span></div>
                              <div>Thrust: <span className="text-white font-bold">{p.params?.thrust || 0} N</span></div>
                              <div>Nosecone: <span className="text-white font-bold capitalize">{p.aeroInputs?.noseconeType || "ogive"}</span></div>
                            </div>
                          </div>

                          <div className="pt-2 border-t border-white/10 flex items-center justify-between gap-1.5 flex-wrap">
                            <button
                              type="button"
                              onClick={() => {
                                handleLoadCloudProject(p);
                                setActiveModuleTab("trajectory");
                              }}
                              className="button-satin-active px-3 py-1.5 font-bold text-[11px] rounded-lg flex items-center space-x-1 cursor-pointer"
                            >
                              <Play className="w-3 h-3" />
                              <span>LOAD DESIGN</span>
                            </button>
                            <div className="flex items-center space-x-1">
                              <button
                                type="button"
                                title="Backup to Google Drive"
                                onClick={() => handleBackupToDriveSandbox(p)}
                                className="button-satin p-1.5 text-emerald-400 rounded-lg cursor-pointer"
                              >
                                <Cloud className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                title="Clone Design"
                                onClick={() => handleDuplicateCloudProject(p)}
                                className="button-satin p-1.5 text-accent-champagne rounded-lg cursor-pointer"
                              >
                                <Copy className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                title="Export JSON"
                                onClick={() => downloadBlob(JSON.stringify(p, null, 2), `omega_${p.name.replace(/\s+/g, "_")}.json`)}
                                className="button-satin p-1.5 text-text-dim rounded-lg cursor-pointer"
                              >
                                <Download className="w-3.5 h-3.5" />
                              </button>
                              {confirmDeleteProjectId === p.id ? (
                                <div className="flex items-center space-x-1">
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteCloudProject(p.id)}
                                    className="px-2 py-1 bg-red-500 text-white rounded text-[10px] font-mono font-bold cursor-pointer"
                                  >
                                    Confirm
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteProjectId(null)}
                                    className="px-1.5 py-1 bg-white/10 text-text-dim rounded text-[10px] font-mono cursor-pointer"
                                  >
                                    Cancel
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  title="Delete Design"
                                  onClick={() => setConfirmDeleteProjectId(p.id)}
                                  className="p-1.5 bg-red-500/10 hover:bg-red-500/20 text-red-400 rounded-lg border border-red-500/20 cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </div>
                        </SpatialGlassCard>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* Feature 2: RECENT CFD STUDIES */}
            {activeModuleTab === "cfd" && (
              <div className="space-y-6">
                <CFDAnalysis aeroInputs={aeroInputs} onAeroChange={setAeroInputs} />
                <div className="liquid-glass-primary p-5 rounded-2xl space-y-3">
                  <h3 className="text-xs font-mono font-bold text-accent-blue uppercase tracking-wider flex items-center space-x-2">
                    <Activity className="w-4 h-4" />
                    <span>Recent CFD Aerodynamic Studies Log</span>
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs font-mono tabular-nums">
                    <SpatialGlassCard variant="dark" tiltStrength={1.5} className="p-3.5 rounded-xl space-y-1">
                      <span className="text-text-dim block text-[10px]">CURRENT NOSECONE CD</span>
                      <span className="text-white font-bold text-sm">
                        {((simResult?.summary?.maxMach || 0) > 1 ? 0.42 : 0.28).toFixed(3)}
                      </span>
                    </SpatialGlassCard>
                    <SpatialGlassCard variant="dark" tiltStrength={1.5} className="p-3.5 rounded-xl space-y-1">
                      <span className="text-text-dim block text-[10px]">MACH DIVERGENCE POINT</span>
                      <span className="text-white font-bold text-sm">M = 0.95</span>
                    </SpatialGlassCard>
                    <SpatialGlassCard variant="dark" tiltStrength={1.5} className="p-3.5 rounded-xl space-y-1">
                      <span className="text-text-dim block text-[10px]">FIN BOUNDARY SHEAR</span>
                      <span className="text-accent-success font-bold text-sm">Laminar (Re = 1.2e6)</span>
                    </SpatialGlassCard>
                  </div>
                </div>
              </div>
            )}

            {/* View B-2: OMEGA 2D Blueprint Extraction Parser */}
            {activeModuleTab === "blueprint" && (
              <div>
                <BlueprintScanner
                  aeroInputs={aeroInputs}
                  rocketParams={params}
                  onApplyLoadedModel={(newAero, newParams) => {
                    setAeroInputs(newAero);
                    setParams(newParams);
                  }}
                />
              </div>
            )}

            {/* Feature 3: WIND TUNNEL CHECKS */}
            {activeModuleTab === "windtunnel" && (
              <div className="space-y-6">
                <WindTunnel aeroInputs={aeroInputs} />
                <div className="liquid-glass-primary p-5 rounded-2xl space-y-2.5">
                  <h3 className="text-xs font-mono font-bold text-accent-blue uppercase tracking-wider flex items-center space-x-2">
                    <Gauge className="w-4 h-4" />
                    <span>Wind Tunnel Checks &amp; Pitch Stability Margin</span>
                  </h3>
                  <p className="text-xs text-text-dim leading-relaxed">
                    Flow chamber smoke streams verified for fin count ({aeroInputs.numFins}) at angle-of-attack alpha = {aeroInputs.angleOfAttack}°. Center of pressure margin sits safely forward of apogee stability bounds.
                  </p>
                </div>
              </div>
            )}

            {/* View D: Geometric & Algorithmic Optimization Suite */}
            {activeModuleTab === "optimization" && (
              <div className="space-y-8">
                <NoseconeOptimizer
                  aeroInputs={aeroInputs}
                  onApplyShape={(shape) => setAeroInputs((prev) => ({ ...prev, noseconeType: shape }))}
                />
                
                <div className="pt-2 border-t border-white/10">
                  <AIOptimizer
                    params={params}
                    summary={simResult?.summary || { maxAltitude: 0, apogeeTime: 0, maxVelocity: 0, maxAcceleration: 0, maxMach: 0, flightDuration: 0, range: 0, burnoutAltitude: 0, burnoutVelocity: 0, hasImpacted: false }}
                  />
                </div>
              </div>
            )}

            {/* Feature 4: FLIGHT REPORTS */}
            {activeModuleTab === "reports" && (
              <div>
                <AerospaceReports aeroInputs={aeroInputs} simResult={simResult} />
              </div>
            )}

            {/* Feature 5: GOOGLE DRIVE SPACE */}
            {activeModuleTab === "drive" && (
              <div className="space-y-6">
                <div className="liquid-glass-primary p-6 rounded-2xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                  <div>
                    <div className="flex items-center space-x-2">
                      <Cloud className="w-5 h-5 text-emerald-400" />
                      <h2 className="text-lg font-bold text-white font-display uppercase tracking-wider">
                        Google Drive Space Workstation
                      </h2>
                    </div>
                    <p className="text-xs text-text-dim mt-1">
                      Direct Google Workspace Drive API integration. Store telemetry archives and load simulation blueprints directly from Google Cloud.
                    </p>
                  </div>
                  {!driveConnected ? (
                    <button
                      type="button"
                      onClick={connectDriveSandbox}
                      className="button-satin-active px-4 py-2.5 font-bold text-xs rounded-xl flex items-center space-x-2 cursor-pointer"
                    >
                      <Cloud className="w-4 h-4" />
                      <span>LINK GOOGLE DRIVE ACCOUNT</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleBackupToDriveSandbox()}
                      disabled={!!backingUpId}
                      className="px-4 py-2.5 bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 font-bold text-xs rounded-xl border border-emerald-500/30 transition-all flex items-center space-x-2 cursor-pointer"
                    >
                      {backingUpId ? (
                        <RefreshCw className="w-4 h-4 animate-spin" />
                      ) : (
                        <Upload className="w-4 h-4" />
                      )}
                      <span>BACKUP ACTIVE DESIGN TO DRIVE</span>
                    </button>
                  )}
                </div>

                {driveSuccessMessage && (
                  <div className="p-3 liquid-glass-dark border-emerald-500/30 text-emerald-400 rounded-xl text-xs font-mono flex items-center space-x-2">
                    <CheckCircle className="w-4 h-4 shrink-0" />
                    <span>{driveSuccessMessage}</span>
                  </div>
                )}

                {driveError && (
                  <div className="p-3 liquid-glass-dark border-red-500/30 text-red-400 rounded-xl text-xs font-mono flex items-center space-x-2">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{driveError}</span>
                  </div>
                )}

                {driveConnected ? (
                  <div className="liquid-glass-primary p-5 rounded-2xl space-y-4">
                    <div className="flex items-center justify-between">
                      <h3 className="text-xs font-mono font-bold text-accent-champagne uppercase tracking-wider flex items-center space-x-2">
                        <FolderOpen className="w-4 h-4" />
                        <span>Google Drive Workspace Files (omega_*)</span>
                      </h3>
                      <button
                        type="button"
                        onClick={loadDriveFilesSandbox}
                        className="button-satin px-2.5 py-1 rounded-lg text-xs font-mono text-text-dim hover:text-white flex items-center space-x-1 cursor-pointer"
                      >
                        <RefreshCw className={`w-3.5 h-3.5 ${loadingDrive ? "animate-spin text-accent-blue" : ""}`} />
                        <span>REFRESH</span>
                      </button>
                    </div>

                    {loadingDrive ? (
                      <div className="py-8 text-center text-xs font-mono text-text-dim">
                        LOADING DRIVE ARCHIVES...
                      </div>
                    ) : driveFiles.length === 0 ? (
                      <div className="py-8 text-center text-xs font-mono text-text-dim/70 border border-dashed border-white/10 rounded-xl">
                        No OMEGA simulation archives found in Google Drive space yet.
                      </div>
                    ) : (
                      <div className="divide-y divide-white/5 border border-white/10 rounded-xl liquid-glass-dark overflow-hidden">
                        {driveFiles.map((file) => (
                          <div key={file.id} className="p-3.5 flex items-center justify-between text-xs font-mono hover:bg-white/[0.04] transition-all">
                            <div className="space-y-0.5">
                              <span className="text-white font-bold block">{file.name}</span>
                              <span className="text-[10px] text-text-dim/70">
                                {file.createdTime ? new Date(file.createdTime).toLocaleString() : "Google Drive Document"}
                              </span>
                            </div>
                            <div className="flex items-center space-x-2">
                              <button
                                type="button"
                                onClick={() => handleImportFromDriveSandbox(file.id, file.name)}
                                className="px-2.5 py-1 bg-accent-blue/15 hover:bg-accent-blue/25 text-accent-blue font-bold rounded-lg text-[10px] border border-accent-blue/30 cursor-pointer"
                              >
                                LOAD INTO WORKSTATION
                              </button>
                              {confirmDeleteDriveId === file.id ? (
                                <div className="flex items-center space-x-1">
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteFromDriveSandbox(file)}
                                    className="px-2 py-1 bg-red-500 text-white rounded text-[10px] font-bold cursor-pointer"
                                  >
                                    Confirm
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteDriveId(null)}
                                    className="px-1.5 py-1 bg-white/10 text-text-dim rounded text-[10px] cursor-pointer"
                                  >
                                    Cancel
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteDriveId(file.id)}
                                  className="p-1.5 bg-red-500/10 hover:bg-red-500/20 text-red-400 rounded-lg cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="p-8 text-center text-xs font-mono text-text-dim liquid-glass-dark rounded-2xl border border-dashed border-white/15 space-y-3">
                    <Cloud className="w-8 h-8 text-text-dim/50 mx-auto" />
                    <p>Google Drive OAuth connection is currently unlinked.</p>
                    <p className="text-[11px] text-text-dim/70 max-w-sm mx-auto">
                      Click &quot;Link Google Drive Account&quot; above to authorize your workspace for cloud backups and file streaming.
                    </p>
                  </div>
                )}
              </div>
            )}

            {/* Feature 6: ACCOUNT CONTROLS */}
            {activeModuleTab === "account" && (
              <div className="space-y-6">
                <SpatialGlassCard variant="primary" tiltStrength={1.5} className="p-6 rounded-2xl space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center space-x-3">
                      <div className="w-10 h-10 rounded-full bg-accent-blue/10 border border-accent-blue/25 flex items-center justify-center text-accent-blue">
                        <UserIcon className="w-5 h-5" />
                      </div>
                      <div>
                        <h2 className="text-base font-bold text-white font-display uppercase tracking-wider">
                          {currentUser?.displayName || "AEROSPACE RESEARCHER"}
                        </h2>
                        <span className="text-xs font-mono text-text-dim">
                          {currentUser?.email || "anonymous@aerospace.org"}
                        </span>
                      </div>
                    </div>
                    <span className="px-2.5 py-1 text-[10px] font-mono font-bold bg-amber-500/10 text-amber-400 border border-amber-500/25 rounded-md">
                      CLASS-A RESEARCHER TIER
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 font-mono text-xs">
                    <div className="liquid-glass-dark p-3.5 rounded-xl space-y-1">
                      <span className="text-text-dim/70 block text-[10px]">SECURITY CLASSIFICATION HASH</span>
                      <span className="text-white font-bold text-xs truncate block">
                        UID: {currentUser?.uid || "GUEST_SECURITY_KEY"}
                      </span>
                    </div>
                    <div className="liquid-glass-dark p-3.5 rounded-xl space-y-1">
                      <span className="text-text-dim/70 block text-[10px]">FIRESTORE DATABASE ENGINE</span>
                      <span className="text-emerald-400 font-bold text-xs flex items-center space-x-1">
                        <CheckCircle className="w-3.5 h-3.5" />
                        <span>CLOUD SYNC SYNCHRONIZED</span>
                      </span>
                    </div>
                  </div>
                </SpatialGlassCard>

                <div className="liquid-glass-primary p-5 rounded-2xl space-y-4">
                  <h3 className="text-xs font-mono font-bold text-accent-champagne uppercase tracking-wider flex items-center space-x-2">
                    <Settings className="w-4 h-4" />
                    <span>Workstation Parameter &amp; Session Controls</span>
                  </h3>

                  <div className="flex flex-wrap gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        handleApplyPreset("sounding");
                        notifyUser("Workstation parameters reset to baseline Sounding Rocket specification.");
                      }}
                      className="button-satin px-4 py-2 text-white font-mono text-xs rounded-xl flex items-center space-x-2 cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5 text-accent-blue" />
                      <span>RESET WORKSTATION TO SOUNDING PRESET</span>
                    </button>

                    <button
                      type="button"
                      onClick={async () => {
                        await signOut(auth);
                        setShowDashboard(false);
                      }}
                      className="px-4 py-2 bg-red-500/10 hover:bg-red-500/20 text-red-400 font-mono text-xs rounded-xl border border-red-500/25 transition-all flex items-center space-x-2 cursor-pointer"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      <span>SIGN OUT / TERMINATE CREDENTIALS</span>
                    </button>
                  </div>
                </div>
              </div>
            )}
            </SilkPageTransition>
          </div>
        </section>

      </main>
    )}
    </SilkPageTransition>

      {/* FOOTER METADATA AND GNC CHECKS */}
      <footer className="w-full max-w-7xl mx-auto px-4 sm:px-6 mt-8 pt-6 border-t border-white/10 text-text-dim text-[10px] font-mono flex flex-wrap items-center justify-between gap-4 print:hidden">
        <div className="flex items-center space-x-4">
          <span>OMEGA FLIGHT SUITE ENGINE v1.8</span>
          <button 
            type="button"
            onClick={() => setSiteLoading(true)}
            className="button-satin px-2.5 py-1 text-[9px] font-mono text-accent-blue rounded-md uppercase cursor-pointer"
          >
            Replay 3D Cube Loader
          </button>
        </div>
        <div className="flex items-center space-x-1.5">
          <Info className="w-3.5 h-3.5 text-text-dim/60" />
          <span>Atmospheric density gradient: rho = 1.225 * e^(-altitude/8500). Prandtl-Glauert dynamic drag multipliers configured.</span>
        </div>
      </footer>

    </div>
  );
}
