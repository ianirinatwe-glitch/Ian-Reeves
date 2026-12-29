/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type {
  MonteCarloConfig,
  MonteCarloResult,
  RocketParameters,
  SimulationResult,
  ThrustCurvePoint,
} from "../simulation/types";
import type { AerodynamicInputs } from "../simulation/aerodynamics";
import { runSimulation } from "../simulation/trajectory";
import { runMonteCarloAsync } from "../simulation/monteCarlo";
import { parseThrustCurve } from "../simulation/propulsion";
import { DEFAULT_MC_CONFIG, DEFAULT_PRESET, PRESETS, PresetKey, defaultMassVariation } from "./presets";
import {
  SavedConfig,
  decodeShare,
  encodeShare,
  loadSavedConfigs,
  persistSavedConfigs,
  sanitizeParams,
} from "./storage";
import { useDesign } from "./useDesign";

export const DEFAULT_AERO: AerodynamicInputs = {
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
};

export type Notify = (message: string, tone?: "info" | "warn" | "error") => void;

/** Serializes inputs so a Monte Carlo result can be flagged stale when anything changes. */
const inputsKey = (p: RocketParameters, curve: ThrustCurvePoint[] | undefined, wave: boolean) =>
  JSON.stringify([p, wave, curve ? curve.length + ":" + curve[curve.length - 1].time + ":" + curve[0].thrust : 0]);

export function useWorkstation(notify: Notify) {
  const initial = useMemo(() => (typeof window !== "undefined" ? decodeShare(window.location.hash) : null), []);

  const [params, setParams] = useState<RocketParameters>(() => initial?.params ?? { ...PRESETS[DEFAULT_PRESET].params });
  const [activePreset, setActivePreset] = useState<PresetKey | "custom">(initial ? "custom" : DEFAULT_PRESET);
  const [useWaveDrag, setUseWaveDrag] = useState(initial?.useWaveDrag ?? true);
  const [thrustCurve, setThrustCurve] = useState<ThrustCurvePoint[] | undefined>();
  const [thrustCurveName, setThrustCurveName] = useState("");
  const [aero, setAero] = useState<AerodynamicInputs>(DEFAULT_AERO);
  const [saved, setSaved] = useState<SavedConfig[]>(() => loadSavedConfigs());

  // ---- vehicle design; while linked it writes the vehicle and motor inputs ----
  const designState = useDesign(!initial);
  const { analysis, linked, setLinked } = designState;
  const flight = analysis.flight;
  const flightKey = flight ? JSON.stringify(flight) : "";
  useEffect(() => {
    if (!linked || !flight) return;
    setParams((p) => ({ ...p, ...flight.patch }));
    setThrustCurve(flight.thrustCurve);
    setThrustCurveName(flight.curveName);
    setAero((a) => ({ ...a, diameter: flight.patch.diameter }));
    setActivePreset("custom");
  }, [linked, flightKey]); // eslint-disable-line react-hooks/exhaustive-deps
  /** Manual vehicle or motor edits take over from the designer. */
  const unlink = useCallback((keys?: string[]) => {
    const environment = ["launchAngle", "windSpeed", "windDirection", "railLength"];
    if (!keys || keys.some((k) => !environment.includes(k))) setLinked(false);
  }, [setLinked]);

  // ---- flight: recomputed live; the solver takes a few milliseconds ----
  const sim: SimulationResult = useMemo(() => {
    const r = runSimulation(params, thrustCurve, useWaveDrag, 0.02);
    return thrustCurveName ? { ...r, thrustCurveName } : r;
  }, [params, thrustCurve, useWaveDrag, thrustCurveName]);

  // ---- Monte Carlo ----
  // Dry-mass scatter follows the vehicle's size until the user types their own value.
  const [mcSettings, setMcSettings] = useState<MonteCarloConfig>({ ...DEFAULT_MC_CONFIG });
  const [ownMassVariation, setOwnMassVariation] = useState(false);
  const mcConfig = useMemo(
    () => (ownMassVariation ? mcSettings : { ...mcSettings, massVariation: defaultMassVariation(params.dryMass) }),
    [mcSettings, ownMassVariation, params.dryMass]
  );
  const setMcConfig = useCallback(
    (next: MonteCarloConfig) => {
      if (next.massVariation !== mcConfig.massVariation) setOwnMassVariation(true);
      setMcSettings(next);
    },
    [mcConfig.massVariation]
  );
  const [mcResult, setMcResult] = useState<MonteCarloResult | null>(null);
  const [mcKey, setMcKey] = useState("");
  const [mcProgress, setMcProgress] = useState<number | null>(null);
  const abort = useRef({ aborted: false });
  const mounted = useRef(true);
  useEffect(() => {
    // Must set true on every mount: StrictMode mounts, unmounts and remounts in development.
    mounted.current = true;
    return () => {
      mounted.current = false;
      abort.current.aborted = true;
    };
  }, []);

  const currentKey = inputsKey(params, thrustCurve, useWaveDrag);
  const mcStale = mcResult !== null && mcKey !== currentKey;

  const runMc = useCallback(
    async (seed?: number) => {
      if (mcProgress !== null) return;
      const signal = { aborted: false };
      abort.current = signal;
      setMcProgress(0);
      try {
        const result = await runMonteCarloAsync(
          params,
          { ...mcConfig, seed },
          thrustCurve,
          useWaveDrag,
          (f) => mounted.current && setMcProgress(f),
          signal
        );
        if (!mounted.current) return;
        setMcResult(result);
        setMcKey(inputsKey(params, thrustCurve, useWaveDrag));
        notify(`Monte Carlo finished: ${result.runs.length} flights, mean apogee ${Math.round(result.meanApogee).toLocaleString()} m.`);
      } catch (e) {
        if (mounted.current && !(e instanceof Error && /cancelled/.test(e.message))) {
          notify("Monte Carlo failed. Check the inputs and try again.", "error");
        }
      } finally {
        if (mounted.current) setMcProgress(null);
      }
    },
    [params, mcConfig, thrustCurve, useWaveDrag, mcProgress, notify]
  );

  const cancelMc = useCallback(() => {
    abort.current.aborted = true;
    notify("Monte Carlo cancelled.", "warn");
  }, [notify]);

  // ---- parameter edits ----
  const setParam = useCallback(<K extends keyof RocketParameters>(key: K, value: RocketParameters[K]) => {
    unlink([key]);
    setParams((p) => ({ ...p, [key]: value }));
    setActivePreset("custom");
  }, [unlink]);

  const patchParams = useCallback((patch: Partial<RocketParameters>) => {
    unlink(Object.keys(patch));
    setParams((p) => ({ ...p, ...patch }));
    setActivePreset("custom");
  }, [unlink]);

  const applyPreset = useCallback(
    (key: PresetKey) => {
      unlink();
      setParams({ ...PRESETS[key].params });
      setActivePreset(key);
      setThrustCurve(undefined);
      setThrustCurveName("");
      setAero((a) => ({ ...a, diameter: PRESETS[key].params.diameter }));
      notify(`Loaded preset: ${PRESETS[key].name}`);
    },
    [notify, unlink]
  );

  const reset = useCallback(() => {
    unlink();
    setParams({ ...PRESETS[DEFAULT_PRESET].params });
    setActivePreset(DEFAULT_PRESET);
    setUseWaveDrag(true);
    setThrustCurve(undefined);
    setThrustCurveName("");
    setAero(DEFAULT_AERO);
    setMcResult(null);
    setOwnMassVariation(false);
    if (window.location.hash) history.replaceState(null, "", window.location.pathname + window.location.search);
    notify("Reset to the default sounding rocket.");
  }, [notify, unlink]);

  const loadThrustCurveText = useCallback(
    (text: string, name: string) => {
      const pts = parseThrustCurve(text);
      if (pts.length < 2) {
        notify("That file needs a header and at least two time,thrust rows.", "error");
        return false;
      }
      if (pts[pts.length - 1].time > 600) {
        notify("Thrust curve is longer than 600 s, which is not a plausible motor.", "error");
        return false;
      }
      unlink();
      setThrustCurve(pts);
      setThrustCurveName(name);
      setActivePreset("custom");
      setParams((p) => ({
        ...p,
        thrust: Number(Math.max(...pts.map((x) => x.thrust)).toFixed(1)),
        burnTime: Number(pts[pts.length - 1].time.toFixed(2)),
      }));
      notify(`Loaded ${name}: ${pts.length} points.`);
      return true;
    },
    [notify, unlink]
  );

  const clearThrustCurve = useCallback(() => {
    unlink();
    setThrustCurve(undefined);
    setThrustCurveName("");
    notify("Using constant thrust again.");
  }, [notify, unlink]);

  // ---- saved configurations ----
  const saveConfig = useCallback(
    (name: string) => {
      const clean = name.trim().slice(0, 60);
      if (!clean) {
        notify("Give the configuration a name first.", "warn");
        return false;
      }
      const next = [{ name: clean, params, savedAt: Date.now() }, ...saved.filter((c) => c.name !== clean)].slice(0, 50);
      setSaved(next);
      if (!persistSavedConfigs(next)) notify("Saved for this session only: browser storage is unavailable.", "warn");
      else notify(`Saved "${clean}".`);
      return true;
    },
    [params, saved, notify]
  );

  const loadConfig = useCallback(
    (cfg: SavedConfig) => {
      const clean = sanitizeParams(cfg.params, PRESETS[DEFAULT_PRESET].params);
      if (!clean) return;
      unlink();
      setParams(clean);
      setActivePreset("custom");
      setThrustCurve(undefined);
      setThrustCurveName("");
      notify(`Loaded "${cfg.name}".`);
    },
    [notify, unlink]
  );

  const deleteConfig = useCallback(
    (name: string) => {
      const next = saved.filter((c) => c.name !== name);
      setSaved(next);
      persistSavedConfigs(next);
    },
    [saved]
  );

  const shareLink = useCallback(async () => {
    const url = `${window.location.origin}${window.location.pathname}${encodeShare(params, useWaveDrag)}`;
    history.replaceState(null, "", url);
    try {
      await navigator.clipboard.writeText(url);
      notify("Link copied. It contains the rocket parameters (not the thrust curve).");
    } catch {
      notify("Link placed in the address bar. Copy it from there.", "warn");
    }
  }, [params, useWaveDrag, notify]);

  /** Applies a whole model from the lab (blueprint scanner) or a cloud project. */
  const applyModel = useCallback((nextParams: RocketParameters, nextAero?: AerodynamicInputs) => {
    const clean = sanitizeParams(nextParams, PRESETS[DEFAULT_PRESET].params);
    unlink();
    if (clean) setParams(clean);
    if (nextAero) setAero(nextAero);
    setActivePreset("custom");
  }, [unlink]);

  return {
    params, setParam, patchParams, activePreset, applyPreset, reset,
    useWaveDrag, setUseWaveDrag,
    thrustCurve, thrustCurveName, loadThrustCurveText, clearThrustCurve,
    aero, setAero, applyModel,
    sim,
    mcConfig, setMcConfig, mcResult, mcStale, mcProgress, runMc, cancelMc,
    saved, saveConfig, loadConfig, deleteConfig,
    shareLink,
    ...designState,
  };
}

export type Workstation = ReturnType<typeof useWorkstation>;
