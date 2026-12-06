/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type { RocketParameters } from "../simulation/types";

/** Safe wrappers: storage can throw (private mode, blocked cookies) or hold corrupt data. */

export interface SavedConfig {
  name: string;
  params: RocketParameters;
  savedAt?: number;
}

const KEY = "omega_saved_configurations"; // same key as earlier versions, so old saves still load

export const PARAM_LIMITS: Record<keyof RocketParameters, readonly [number, number]> = {
  dryMass: [0.01, 100000],
  propellantMass: [0, 100000],
  thrust: [0, 5_000_000],
  exhaustVelocity: [100, 6000],
  burnTime: [0.05, 600],
  dragCoefficient: [0, 3],
  diameter: [0.005, 10],
  launchAngle: [1, 90],
  windSpeed: [0, 80],
  windDirection: [0, 360],
  railLength: [0.1, 100],
};

const KEYS = Object.keys(PARAM_LIMITS) as (keyof RocketParameters)[];

/** Returns clean parameters, or null when any field is missing or not a finite number. */
export function sanitizeParams(raw: unknown, fallback?: RocketParameters): RocketParameters | null {
  if (typeof raw !== "object" || raw === null) return null;
  const src = raw as Record<string, unknown>;
  const out = {} as RocketParameters;
  for (const k of KEYS) {
    let v = src[k];
    if (typeof v !== "number" || !Number.isFinite(v)) {
      if (fallback) v = fallback[k];
      else return null;
    }
    const [lo, hi] = PARAM_LIMITS[k];
    out[k] = Math.min(hi, Math.max(lo, v as number));
  }
  return out;
}

export function loadSavedConfigs(): SavedConfig[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(KEY) || "[]");
    if (!Array.isArray(parsed)) return [];
    const out: SavedConfig[] = [];
    for (const item of parsed) {
      const params = sanitizeParams((item as SavedConfig)?.params);
      const name = (item as SavedConfig)?.name;
      if (params && typeof name === "string" && name.trim()) out.push({ name: name.trim().slice(0, 60), params });
    }
    return out;
  } catch {
    return [];
  }
}

export function persistSavedConfigs(list: SavedConfig[]): boolean {
  try {
    localStorage.setItem(KEY, JSON.stringify(list));
    return true;
  } catch {
    return false;
  }
}

/* ------------------------------------------------------------ share links */

interface SharePayload {
  p: RocketParameters;
  w?: boolean;
}

const toB64 = (s: string) => btoa(String.fromCharCode(...new TextEncoder().encode(s))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const fromB64 = (s: string) => {
  const bin = atob(s.replace(/-/g, "+").replace(/_/g, "/"));
  return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
};

export function encodeShare(params: RocketParameters, useWaveDrag: boolean): string {
  const payload: SharePayload = { p: params, w: useWaveDrag };
  return `#c=${toB64(JSON.stringify(payload))}`;
}

export function decodeShare(hash: string): { params: RocketParameters; useWaveDrag: boolean } | null {
  const match = /^#c=([A-Za-z0-9_-]{10,4000})$/.exec(hash);
  if (!match) return null;
  try {
    const data = JSON.parse(fromB64(match[1])) as SharePayload;
    const params = sanitizeParams(data.p);
    if (!params) return null;
    return { params, useWaveDrag: data.w !== false };
  } catch {
    return null;
  }
}
