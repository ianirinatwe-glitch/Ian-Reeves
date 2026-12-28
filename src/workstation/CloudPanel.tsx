/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState } from "react";
import { onAuthStateChanged, signOut, type User } from "firebase/auth";
import { auth, saveProject, type AerospaceProject } from "../lib/firebase";
import { AuthView } from "../components/AuthView";
import { DashboardView } from "../components/DashboardView";
import { parseDesign } from "../vehicle/design";
import { Panel } from "../ui/primitives";
import type { Notify, Workstation } from "./useWorkstation";

/**
 * Optional cloud layer: sign in, list projects, load or save the current design.
 * Loaded lazily, so the workstation works fully offline and without an account.
 */
export default function CloudPanel({ ws, notify }: { ws: Workstation; notify: Notify }) {
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(false);
  const [active, setActive] = useState<AerospaceProject | null>(null);
  const [name, setName] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => onAuthStateChanged(auth, (u) => { setUser(u); setReady(true); }), []);

  if (!ready) return <div className="ow-fallback">Checking sign-in…</div>;
  if (!user) return <AuthView onAuthSuccess={() => undefined} />;

  const saveCurrent = async () => {
    const clean = name.trim();
    if (!clean) return notify("Name the project first.", "warn");
    setSaving(true);
    try {
      const project: AerospaceProject = {
        id: active?.id ?? crypto.randomUUID(),
        userId: user.uid,
        name: clean,
        createdAt: active?.createdAt ?? Date.now(),
        updatedAt: Date.now(),
        params: ws.params,
        aeroInputs: ws.aero,
        activePreset: ws.activePreset,
        thrustCurveName: ws.thrustCurveName,
        thrustCurve: ws.thrustCurve,
        useWaveDrag: ws.useWaveDrag,
        mcConfig: ws.mcConfig,
        design: ws.design,
      };
      // Firestore rejects `undefined`, so drop undefined fields before saving.
      await saveProject(JSON.parse(JSON.stringify(project)) as AerospaceProject);
      setActive(project);
      notify(`Saved "${clean}" to your account.`);
    } catch {
      notify("Could not save to the cloud. Check your connection and try again.", "error");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="ow-stack" style={{ gap: 16 }}>
      <Panel title="Save current design" hint={user.email ?? "Signed in"}>
        <div className="ow-row">
          <input
            className="ow-input"
            style={{ maxWidth: 320, paddingRight: 10 }}
            placeholder="Project name"
            aria-label="Project name"
            value={name}
            maxLength={60}
            onChange={(e) => setName(e.target.value)}
          />
          <button type="button" className="ow-btn ow-btn-primary" disabled={saving} onClick={saveCurrent}>
            {saving ? "Saving…" : active ? "Update project" : "Save to cloud"}
          </button>
        </div>
      </Panel>

      <DashboardView
        user={user}
        activeProject={active}
        onLoadProject={(project) => {
          ws.applyModel(project.params, project.aeroInputs);
          if (project.thrustCurve && project.thrustCurve.length > 1) {
            const text = "time,thrust\n" + project.thrustCurve.map((p) => `${p.time},${p.thrust}`).join("\n");
            ws.loadThrustCurveText(text, project.thrustCurveName || "project-curve.csv");
            ws.applyModel(project.params, project.aeroInputs);
          }
          const design = parseDesign(project.design);
          if (design) ws.setDesign(design);
          ws.setUseWaveDrag(project.useWaveDrag !== false);
          setActive(project);
          setName(project.name);
          notify(`Loaded "${project.name}".`);
        }}
        onLogout={() => { void signOut(auth); setActive(null); }}
        onNewProject={() => { ws.reset(); setActive(null); setName(""); }}
      />
    </div>
  );
}
