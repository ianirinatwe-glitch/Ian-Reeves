import React, { useState, useEffect } from "react";
import { motion } from "motion/react";
import {
  Rocket,
  Gauge,
  Wind,
  FileText,
  Settings,
  Trash2,
  Copy,
  Edit3,
  Share2,
  Download,
  Plus,
  RefreshCw,
  LogOut,
  User as UserIcon,
  Check,
  Cloud,
  AlertCircle,
} from "lucide-react";
import {
  SpatialGlassCard,
  SilkPageTransition,
  GlassShatterSurface,
  FollowText,
  SILK_EASE,
} from "./LiquidGlass";
import {
  auth,
  getUserProjects,
  saveProject,
  renameProject,
  deleteProject,
  AerospaceProject,
} from "../lib/firebase";
import { signOut } from "firebase/auth";
import {
  isDriveAuthorized,
  authorizeDrive,
  listDriveFiles,
  uploadToDrive,
  downloadFromDrive,
  deleteFromDrive,
  DriveFile,
} from "../lib/googleDrive";

interface DashboardViewProps {
  user: any;
  onLoadProject: (project: AerospaceProject, targetTab?: "trajectory" | "cfd" | "windtunnel" | "reports") => void;
  activeProject: AerospaceProject | null;
  onLogout: () => void;
  onNewProject: () => void;
}

export function DashboardView({
  user,
  onLoadProject,
  activeProject,
  onLogout,
  onNewProject,
}: DashboardViewProps) {
  const [projects, setProjects] = useState<AerospaceProject[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<"projects" | "cfd" | "wind" | "reports" | "settings" | "drive">("projects");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [confirmDeleteProjectId, setConfirmDeleteProjectId] = useState<string | null>(null);
  const [confirmDeleteDriveFileId, setConfirmDeleteDriveFileId] = useState<string | null>(null);
  const [confirmWorkspaceReset, setConfirmWorkspaceReset] = useState<boolean>(false);

  // Google Drive Integration States
  const [driveConnected, setDriveConnected] = useState<boolean>(isDriveAuthorized());
  const [driveFiles, setDriveFiles] = useState<DriveFile[]>([]);
  const [loadingDrive, setLoadingDrive] = useState<boolean>(false);
  const [backingUpId, setBackingUpId] = useState<string | null>(null);
  const [driveError, setDriveError] = useState<string>("");
  const [driveSuccessMessage, setDriveSuccessMessage] = useState<string>("");
  const [driveNoticeVisible, setDriveNoticeVisible] = useState<boolean>(false);

  const fetchUserRecords = async () => {
    setLoading(true);
    try {
      const list = await getUserProjects(user.uid);
      setProjects(list);
    } catch (e) {
      console.error("Dashboard list lookups failed", e);
    } finally {
      setLoading(false);
    }
  };

  // Autoload Drive files if connected upon component mount or whenever connected state changes
  useEffect(() => {
    if (user) {
      fetchUserRecords();
    }
  }, [user]);

  useEffect(() => {
    if (driveConnected) {
      loadDriveFiles();
    }
  }, [driveConnected]);

  const showDriveSuccess = (msg: string) => {
    setDriveError("");
    setDriveSuccessMessage(msg);
    setDriveNoticeVisible(true);
  };

  const showDriveError = (msg: string) => {
    setDriveSuccessMessage("");
    setDriveError(msg);
    setDriveNoticeVisible(true);
  };

  const connectDrive = async () => {
    setDriveError("");
    setDriveSuccessMessage("");
    setDriveNoticeVisible(false);
    try {
      await authorizeDrive();
      setDriveConnected(true);
      showDriveSuccess("Google Drive integrated successfully. Real-time file streaming initialized.");
    } catch (err: any) {
      showDriveError(err?.message || "Google authentication handshake aborted.");
    }
  };

  const loadDriveFiles = async () => {
    setLoadingDrive(true);
    setDriveError("");
    try {
      const files = await listDriveFiles();
      setDriveFiles(files);
    } catch (err: any) {
      showDriveError(err?.message || "Failed to load files from Google Drive bounds.");
      if (err?.message?.includes("401") || err?.message?.includes("unauthorized") || err?.message?.includes("access token")) {
        setDriveConnected(false);
      }
    } finally {
      setLoadingDrive(false);
    }
  };

  const handleBackupToDrive = async (project: AerospaceProject) => {
    setDriveError("");
    setDriveSuccessMessage("");
    setBackingUpId(project.id);
    try {
      if (!isDriveAuthorized()) {
        await authorizeDrive();
        setDriveConnected(true);
      }

      const fileName = `omega_design_${project.name.replace(/\s+/g, "_").toLowerCase()}.json`;
      const content = JSON.stringify(project, null, 2);

      let filesList: DriveFile[] = [];
      try {
        filesList = await listDriveFiles();
        setDriveFiles(filesList);
      } catch {
        // Safe fallback
      }

      const existingFile = filesList.find((f) => f.name === fileName);
      await uploadToDrive(fileName, content, "application/json", existingFile?.id);

      showDriveSuccess(`Configuration "${project.name}" successfully archived in Google Drive workspace.`);
      await loadDriveFiles();
    } catch (err: any) {
      showDriveError(err?.message || "Archive to Google Drive failed.");
    } finally {
      setBackingUpId(null);
    }
  };

  const handleImportFromDrive = async (fileId: string, _fileName: string) => {
    setDriveError("");
    setDriveSuccessMessage("");
    setLoadingDrive(true);
    try {
      const rawContent = await downloadFromDrive(fileId);
      const parsed = JSON.parse(rawContent);

      if (!parsed || typeof parsed !== "object" || !parsed.params || !parsed.name) {
        throw new Error("Target file content format does not represent a valid Aerospace Project specification.");
      }

      const imported: AerospaceProject = {
        ...parsed,
        id: parsed.id || "prj_" + Date.now().toString(36),
        userId: user.uid,
        updatedAt: Date.now(),
      };

      await saveProject(imported);
      onLoadProject(imported, "trajectory");

      showDriveSuccess(`Design "${imported.name}" loaded successfully into Virtual Wind Chamber.`);
      fetchUserRecords();
    } catch (err: any) {
      showDriveError(err?.message || "Failed to download/import the selected configuration.");
    } finally {
      setLoadingDrive(false);
    }
  };

  const handleDeleteFromDrive = async (file: DriveFile) => {
    setDriveError("");
    setDriveSuccessMessage("");
    setLoadingDrive(true);
    try {
      await deleteFromDrive(file.id);
      setConfirmDeleteDriveFileId(null);
      showDriveSuccess(`File "${file.name}" was permanently deleted.`);
      await loadDriveFiles();
    } catch (err: any) {
      showDriveError(err?.message || "Failed to complete deletion on Google Drive.");
    } finally {
      setLoadingDrive(false);
    }
  };

  const handleRename = async (projectId: string) => {
    if (!editName.trim()) return;
    try {
      await renameProject(projectId, editName.trim());
      setEditingId(null);
      fetchUserRecords();
    } catch (err) {
      console.error(err);
    }
  };

  const handleDuplicate = async (project: AerospaceProject) => {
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
      fetchUserRecords();
    } catch (err) {
      console.error(err);
    }
  };

  const handleDelete = async (projectId: string) => {
    try {
      await deleteProject(projectId);
      setConfirmDeleteProjectId(null);
      fetchUserRecords();
    } catch (err) {
      console.error(err);
    }
  };

  const handleExport = (project: AerospaceProject) => {
    const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(project, null, 2));
    const downloadAnchor = document.createElement("a");
    downloadAnchor.setAttribute("href", dataStr);
    downloadAnchor.setAttribute("download", `omega_export_${project.name.replace(/\s+/g, "_").toLowerCase()}.json`);
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();
  };

  const handleShare = (projectId: string) => {
    const shareLink = `${window.location.origin}?share=${projectId}`;
    navigator.clipboard.writeText(shareLink);
    setCopiedId(projectId);
    setTimeout(() => setCopiedId(null), 2500);
  };

  return (
    <div className="liquid-glass-primary p-6 space-y-6">
      
      {/* Header Profile Section */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-4 border-b border-white/10 pb-6">
        <div className="flex items-center space-x-4">
          <div className="w-12 h-12 rounded-xl bg-white/[0.06] border border-white/15 flex items-center justify-center text-text-bright relative">
            <UserIcon className="w-5 h-5 text-accent-blue" />
            <span className="absolute bottom-[-2px] right-[-2px] w-2.5 h-2.5 bg-accent-success rounded-full border-2 border-[#06080D]" />
          </div>
          <div>
            <span className="text-[10px] font-mono tracking-widest text-text-dim uppercase font-bold block">
              LOGGED IN AS RESEARCHER
            </span>
            <FollowText as="h3" strength={2.5} className="text-base font-display font-semibold text-white">
              {user.displayName || user.email?.split("@")[0]}
            </FollowText>
            <p className="text-[11px] font-mono text-text-dim">{user.email}</p>
          </div>
        </div>

        <div className="flex items-center space-x-2 w-full sm:w-auto">
          <button
            type="button"
            onClick={fetchUserRecords}
            className="button-satin p-2 text-text-bright rounded-lg cursor-pointer"
            title="Reload Mission Records"
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </button>
          
          <button
            type="button"
            onClick={onNewProject}
            className="button-satin-active flex-1 sm:flex-initial px-4 py-2 font-mono font-bold text-xs rounded-lg flex items-center justify-center space-x-1.5 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>NEW CONFIG</span>
          </button>

          <button
            type="button"
            onClick={() => signOut(auth).then(onLogout)}
            className="p-2 bg-white/[0.04] border border-red-500/20 hover:border-red-500/45 text-red-400 hover:text-red-300 rounded-lg transition-colors cursor-pointer"
            title="Terminate Credentials"
          >
            <LogOut className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Nav Sub-Tabs with Liquid Glass selection pill */}
      <div className="liquid-glass-dark p-1.5 rounded-xl flex space-x-1.5 overflow-x-auto">
        {[
          { id: "projects", label: "SAVED ROCKET DESIGNS", icon: Rocket },
          { id: "cfd", label: "RECENT CFD STUDIES", icon: Wind },
          { id: "wind", label: "WIND TUNNEL CHECKS", icon: Gauge },
          { id: "reports", label: "FLIGHT REPORTS", icon: FileText },
          { id: "drive", label: "GOOGLE DRIVE SPACE", icon: Cloud },
          { id: "settings", label: "ACCOUNT CONTROLS", icon: Settings },
        ].map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id as any)}
              className={`relative text-xs font-satoshi font-bold tracking-wider px-3.5 py-2 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 flex items-center space-x-1.5 focus:outline-none ${
                isActive ? "text-accent-blue" : "text-text-dim hover:text-white"
              }`}
            >
              {isActive && (
                <motion.span
                  layoutId="dashboard-tab-pill"
                  transition={{ duration: 0.28, ease: SILK_EASE }}
                  className="absolute inset-0 rounded-lg bg-accent-blue/12 border border-accent-blue/30 shadow-[inset_0_1px_0_rgba(186,230,253,0.22)]"
                />
              )}
              <Icon className="w-3.5 h-3.5 relative z-10" />
              <span className="relative z-10">{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Interactive Tabs Panel */}
      <div className="min-h-[220px]">
        {loading ? (
          <div className="flex flex-col items-center justify-center h-40 space-y-2 text-text-dim font-mono">
            <RefreshCw className="w-6 h-6 animate-spin text-accent-blue" />
            <span className="text-xs">LOADING TELEMETRY HANDSHAKES...</span>
          </div>
        ) : (
          <SilkPageTransition sectionKey={`dash-tab-${activeTab}`}>
            {activeTab === "projects" && (
              <div className="space-y-3">
                {projects.length === 0 ? (
                  <div className="text-center py-10 border border-dashed border-white/10 rounded-xl font-mono text-xs text-text-dim">
                    No saved rocket designs found in cloud synchronization bounds.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {projects.map((project) => (
                      <SpatialGlassCard
                        key={project.id}
                        variant={activeProject?.id === project.id ? "primary" : "dark"}
                        tiltStrength={1.8}
                        className={`p-4 rounded-xl flex flex-col justify-between ${
                          activeProject?.id === project.id
                            ? "border-accent-blue/35 shadow-[0_12px_32px_rgba(125,211,252,0.1)]"
                            : "border-white/10 hover:border-white/20"
                        }`}
                      >
                        <div>
                          {editingId === project.id ? (
                            <div className="flex items-center space-x-2 mb-2">
                              <input
                                type="text"
                                value={editName}
                                onChange={(e) => setEditName(e.target.value)}
                                className="glass-input px-2 py-1 text-xs"
                              />
                              <button
                                type="button"
                                onClick={() => handleRename(project.id)}
                                className="button-satin-active px-2.5 py-1 font-mono font-bold text-[10px] rounded-md cursor-pointer"
                              >
                                SAVE
                              </button>
                            </div>
                          ) : (
                            <div className="flex items-center justify-between gap-2">
                              <h4 className="text-sm font-display font-bold text-white tracking-tight truncate">
                                {project.name}
                              </h4>
                              {activeProject?.id === project.id && (
                                <span className="text-[9px] font-mono bg-accent-blue/15 text-accent-blue px-2 py-0.5 rounded-md border border-accent-blue/25 uppercase tracking-wider font-bold shrink-0">
                                  ACTIVE IN TUNNEL
                                </span>
                              )}
                            </div>
                          )}
                          <p className="text-[10px] font-mono text-text-dim mt-1">
                            Updated {new Date(project.updatedAt).toLocaleString()}
                          </p>
                          
                          {/* Rocket summary metadata */}
                          <div className="mt-3 flex flex-wrap gap-3 text-[10px] font-mono text-text-dim/85 tabular-nums">
                            <span>Dry Mass: {project.params.dryMass}kg</span>
                            <span>Propellant: {project.params.propellantMass}kg</span>
                            <span>Cd: {project.params.dragCoefficient}</span>
                          </div>
                        </div>

                        {/* Interactive Toolbar handles */}
                        <div className="mt-4 pt-3 border-t border-white/10 flex items-center justify-between gap-2 flex-wrap">
                          <button
                            type="button"
                            onClick={() => onLoadProject(project, "trajectory")}
                            className="button-satin px-3 py-1 text-xs font-mono font-bold text-text-bright rounded-lg cursor-pointer"
                          >
                            LOAD CONFIG
                          </button>

                          <div className="flex items-center space-x-1 text-text-dim">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingId(project.id);
                                setEditName(project.name);
                              }}
                              className="p-1.5 hover:text-white rounded-lg hover:bg-white/10 transition-colors cursor-pointer"
                              title="Rename Aerospace Study"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDuplicate(project)}
                              className="p-1.5 hover:text-white rounded-lg hover:bg-white/10 transition-colors cursor-pointer"
                              title="Duplicate Configuration"
                            >
                              <Copy className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleShare(project.id)}
                              className="p-1.5 hover:text-white rounded-lg hover:bg-white/10 transition-colors cursor-pointer relative"
                              title="Copy Security Share Link"
                            >
                              {copiedId === project.id ? (
                                <Check className="w-3.5 h-3.5 text-accent-success" />
                              ) : (
                                <Share2 className="w-3.5 h-3.5" />
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleBackupToDrive(project)}
                              disabled={backingUpId === project.id}
                              className={`p-1.5 hover:text-white rounded-lg hover:bg-white/10 transition-colors cursor-pointer ${
                                backingUpId === project.id ? "text-accent-blue" : ""
                              }`}
                              title="Backup Configuration to Google Drive"
                            >
                              <Cloud className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleExport(project)}
                              className="p-1.5 hover:text-white rounded-lg hover:bg-white/10 transition-colors cursor-pointer"
                              title="Export Scheme Coordinates"
                            >
                              <Download className="w-3.5 h-3.5" />
                            </button>
                            {confirmDeleteProjectId === project.id ? (
                              <div className="flex items-center space-x-1 ml-1">
                                <button
                                  type="button"
                                  onClick={() => handleDelete(project.id)}
                                  className="px-2 py-0.5 bg-red-500 text-white rounded text-[10px] font-mono font-bold cursor-pointer"
                                >
                                  Delete
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteProjectId(null)}
                                  className="px-1.5 py-0.5 bg-white/10 text-text-dim rounded text-[10px] font-mono cursor-pointer"
                                >
                                  Cancel
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteProjectId(project.id)}
                                className="p-1.5 hover:text-red-400 rounded-lg hover:bg-white/10 transition-colors cursor-pointer"
                                title="Purge Design Profile"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>

                      </SpatialGlassCard>
                    ))}
                  </div>
                )}
              </div>
            )}

            {activeTab === "cfd" && (
              <div className="space-y-3">
                {projects.filter((p) => p.aeroInputs).length === 0 ? (
                  <div className="text-center py-10 border border-dashed border-white/10 rounded-xl font-mono text-xs text-text-dim">
                    No CFD aerodynamics analysis found in telemetry profiles.
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {projects.map((project) => (
                      <div
                        key={project.id}
                        className="p-3.5 rounded-xl liquid-glass-dark flex items-center justify-between gap-3"
                      >
                        <div>
                          <h4 className="text-xs font-mono font-bold text-white uppercase">{project.name} - Aero CFD Mesh</h4>
                          <p className="text-[10px] text-text-dim font-mono mt-0.5 tabular-nums">
                            Nose Cone: <span className="text-white">{project.aeroInputs.noseconeType}</span> | Velocity: <span className="text-white">{project.aeroInputs.velocity} m/s</span>
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => onLoadProject(project, "cfd")}
                          className="button-satin px-3 py-1.5 font-mono text-[10px] font-bold text-text-bright rounded-lg cursor-pointer whitespace-nowrap shrink-0"
                        >
                          OPEN CFD
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {activeTab === "wind" && (
              <div className="space-y-3">
                {projects.filter((p) => p.aeroInputs).length === 0 ? (
                  <div className="text-center py-10 border border-dashed border-white/10 rounded-xl font-mono text-xs text-text-dim">
                    No recent wind tunnel sweeps saved. Execute tests in the tunnel.
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {projects.map((project) => (
                      <div
                        key={project.id}
                        className="p-3.5 rounded-xl liquid-glass-dark flex items-center justify-between gap-3"
                      >
                        <div>
                          <h4 className="text-xs font-mono font-bold text-white uppercase">{project.name} - Virtual Wind Chamber</h4>
                          <p className="text-[10px] text-text-dim font-mono mt-0.5 tabular-nums">
                            Fin Span: <span className="text-white">{project.aeroInputs.finSpan}m</span> | Fin Count: <span className="text-white">{project.aeroInputs.numFins} fins</span>
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => onLoadProject(project, "windtunnel")}
                          className="button-satin px-3 py-1.5 font-mono text-[10px] font-bold text-text-bright rounded-lg cursor-pointer whitespace-nowrap shrink-0"
                        >
                          RUN TUNNEL
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {activeTab === "reports" && (
              <div className="space-y-3">
                {projects.length === 0 ? (
                  <div className="text-center py-10 border border-dashed border-white/10 rounded-xl font-mono text-xs text-text-dim">
                    No saved reports compiled. Initiate simulations to compile summaries.
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {projects.map((project) => (
                      <div
                        key={project.id}
                        className="p-3.5 rounded-xl liquid-glass-dark flex items-center justify-between gap-3"
                      >
                        <div>
                          <h4 className="text-xs font-mono font-bold text-white uppercase">{project.name} - Compilation Sheet</h4>
                          <p className="text-[10px] text-text-dim font-mono mt-0.5 tabular-nums">
                            Target burnout velocity: <span className="text-white">{(project.simResult?.summary?.burnoutVelocity || 0).toFixed(1)} m/s</span>
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => onLoadProject(project, "reports")}
                          className="button-satin px-3 py-1.5 font-mono text-[10px] font-bold text-text-bright rounded-lg cursor-pointer whitespace-nowrap shrink-0"
                        >
                          READ SHEETS
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {activeTab === "drive" && (
              <div className="space-y-4">
                {/* Dismissible Glass Shatter Handshake Alerts */}
                <GlassShatterSurface
                  visible={driveNoticeVisible && !!(driveSuccessMessage || driveError)}
                  onExited={() => {
                    setDriveSuccessMessage("");
                    setDriveError("");
                  }}
                >
                  {driveSuccessMessage && (
                    <div className="p-3 liquid-glass-dark border-emerald-500/35 text-emerald-300 rounded-xl text-xs flex items-center justify-between gap-3 font-mono">
                      <div className="flex items-center space-x-2">
                        <Check className="w-4 h-4 shrink-0" />
                        <span>{driveSuccessMessage}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setDriveNoticeVisible(false)}
                        className="text-[10px] uppercase text-text-dim hover:text-white cursor-pointer shrink-0"
                      >
                        Dismiss
                      </button>
                    </div>
                  )}

                  {driveError && (
                    <div className="p-3 liquid-glass-dark border-red-500/35 text-red-300 rounded-xl text-xs flex items-center justify-between gap-3 font-mono">
                      <div className="flex items-center space-x-2">
                        <AlertCircle className="w-4 h-4 shrink-0" />
                        <span>{driveError}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setDriveNoticeVisible(false)}
                        className="text-[10px] uppercase text-text-dim hover:text-white cursor-pointer shrink-0"
                      >
                        Dismiss
                      </button>
                    </div>
                  )}
                </GlassShatterSurface>

                {!driveConnected ? (
                  <div className="p-6 border border-dashed border-white/15 rounded-2xl liquid-glass-dark flex flex-col items-center justify-center text-center space-y-4 max-w-lg mx-auto">
                    <div className="w-12 h-12 rounded-full bg-accent-champagne/10 border border-accent-champagne/30 flex items-center justify-center text-accent-champagne">
                      <Cloud className="w-6 h-6" />
                    </div>
                    <div className="space-y-1">
                      <h4 className="text-sm font-sans font-medium text-white">Integrate Google Drive Space</h4>
                      <p className="text-xs text-text-dim font-serif leading-normal max-w-sm">
                        Securely archive your aerospace simulations and sounding rocket designs in your personal Google Drive cloud workspace.
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={connectDrive}
                      className="button-satin-active px-5 py-2.5 font-sans font-bold text-xs rounded-xl transition-all cursor-pointer flex items-center space-x-2"
                    >
                      <Cloud className="w-4 h-4" />
                      <span>LINK GOOGLE DRIVE ACCOUNT</span>
                    </button>
                    <span className="text-[10px] font-space-mono text-text-dim/70">With permission from the app&apos;s user</span>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {/* Synchronized drive workspace header */}
                    <div className="flex items-center justify-between p-3.5 liquid-glass-dark rounded-xl">
                      <div className="flex items-center space-x-3">
                        <div className="w-8 h-8 rounded-lg bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
                          <Cloud className="w-4 h-4" />
                        </div>
                        <div>
                          <div className="flex items-center space-x-1.5">
                            <h4 className="text-xs font-bold text-white uppercase font-display">GOOGLE DRIVE CLOUD INTERACTION</h4>
                            <span className="text-[8px] font-space-mono bg-emerald-500/20 text-emerald-400 px-1.5 py-0.5 rounded uppercase border border-emerald-500/35">
                              SECURELY CONNECTED
                            </span>
                          </div>
                          <p className="text-[10px] text-text-dim font-space-mono">
                            Showing workspace files saved with drive.file authority bounds.
                          </p>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={loadDriveFiles}
                        disabled={loadingDrive}
                        className="button-satin px-3 py-1.5 text-white font-space-mono text-xs rounded-lg cursor-pointer flex items-center space-x-1"
                      >
                        <RefreshCw className={`w-3 h-3 ${loadingDrive ? "animate-spin text-accent-blue" : ""}`} />
                        <span>RELOAD</span>
                      </button>
                    </div>

                    {/* Files display */}
                    {loadingDrive ? (
                      <div className="flex flex-col items-center justify-center py-12 space-y-2 text-text-dim font-space-mono">
                        <RefreshCw className="w-5 h-5 animate-spin text-accent-blue" />
                        <span className="text-xs">SCANNING CLOUD REPOSITORY...</span>
                      </div>
                    ) : driveFiles.length === 0 ? (
                      <div className="text-center py-10 border border-dashed border-white/10 rounded-xl font-space-mono text-xs text-text-dim liquid-glass-dark">
                        No design blueprints found on Google Drive. Click the backup cloud icon (<Cloud className="w-3.5 h-3.5 inline mx-0.5" />) on any local design to archive it.
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 gap-2.5">
                        {driveFiles.map((file) => {
                          const cleanName = file.name
                            .replace(/^omega_design_/, "")
                            .replace(/\.json$/, "")
                            .split("_")
                            .map((word) => word.toUpperCase())
                            .join(" ");

                          return (
                            <div
                              key={file.id}
                              className="p-3.5 rounded-xl liquid-glass-dark flex flex-wrap items-center justify-between gap-2 hover:border-white/20 transition-all group"
                            >
                              <div className="space-y-1">
                                <div className="flex items-center space-x-2">
                                  <span className="text-xs font-medium text-white tracking-wide uppercase font-display">
                                    {cleanName}
                                  </span>
                                  <span className="text-[9px] font-space-mono text-text-dim border border-white/10 rounded px-1.5 py-0.5">
                                    JSON SPEC
                                  </span>
                                </div>
                                <div className="text-[10px] text-text-dim/80 font-space-mono">
                                  Created: {file.createdTime ? new Date(file.createdTime).toLocaleString() : "Unknown"} | ID: <span className="text-text-dim/60 text-[9px]">{file.id}</span>
                                </div>
                              </div>

                              <div className="flex items-center space-x-1.5">
                                <button
                                  type="button"
                                  onClick={() => handleImportFromDrive(file.id, file.name)}
                                  className="px-2.5 py-1.5 bg-accent-blue/15 hover:bg-accent-blue text-accent-blue hover:text-bg-deep font-space-mono font-bold text-[10px] rounded-lg transition-all flex items-center space-x-1 cursor-pointer border border-accent-blue/25"
                                  title="Download and load into workstation"
                                >
                                  <Download className="w-3 h-3" />
                                  <span>LOAD DESIGNS</span>
                                </button>

                                {confirmDeleteDriveFileId === file.id ? (
                                  <div className="flex items-center space-x-1">
                                    <button
                                      type="button"
                                      onClick={() => handleDeleteFromDrive(file)}
                                      className="px-2 py-1 bg-red-500 text-white rounded text-[10px] font-mono font-bold cursor-pointer"
                                    >
                                      Confirm
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setConfirmDeleteDriveFileId(null)}
                                      className="px-1.5 py-1 bg-white/10 text-text-dim rounded text-[10px] font-mono cursor-pointer"
                                    >
                                      Cancel
                                    </button>
                                  </div>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteDriveFileId(file.id)}
                                    className="p-1.5 bg-red-500/10 hover:bg-red-500/20 text-red-400 hover:text-red-300 rounded-lg border border-red-500/20 transition-all cursor-pointer"
                                    title="Purge permanently from Google Drive"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {activeTab === "settings" && (
              <div className="space-y-4 font-space-mono text-xs max-w-md">
                <div className="p-4 rounded-xl liquid-glass-dark space-y-3">
                  <h4 className="text-xs font-bold text-accent-champagne font-display">SECURITY CERTIFICATE CLASSIFICATIONS</h4>
                  
                  <div className="space-y-1.5 text-[11px] text-text-dim">
                    <div className="flex justify-between gap-2">
                      <span>Unique Security Hash (UID):</span>
                      <span className="text-white font-bold text-[9px] select-all truncate">{user.uid}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>Authority Tier:</span>
                      <span className="text-white font-bold">Standard Analytical Access</span>
                    </div>
                    <div className="flex justify-between">
                      <span>Sync Engine:</span>
                      <span className="text-white font-bold">Cloud-Firestore ABAC</span>
                    </div>
                  </div>
                </div>

                <div className="flex gap-2">
                  {confirmWorkspaceReset ? (
                    <div className="flex-1 flex items-center justify-between gap-2 p-2.5 rounded-xl liquid-glass-dark border border-amber-500/30">
                      <span className="text-[10px] text-amber-300">Reset to default Sounding Rocket?</span>
                      <div className="flex items-center space-x-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setConfirmWorkspaceReset(false);
                            onNewProject();
                          }}
                          className="px-2.5 py-1 bg-amber-500 text-black font-bold text-[10px] rounded cursor-pointer"
                        >
                          Confirm
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmWorkspaceReset(false)}
                          className="px-2 py-1 bg-white/10 text-text-dim text-[10px] rounded cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmWorkspaceReset(true)}
                      className="button-satin flex-1 py-2.5 text-white font-bold text-[10px] rounded-xl uppercase cursor-pointer"
                    >
                      Reset Workspace
                    </button>
                  )}
                </div>
              </div>
            )}
          </SilkPageTransition>
        )}
      </div>

    </div>
  );
}
