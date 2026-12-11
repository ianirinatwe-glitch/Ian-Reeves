/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

/** Pure request validation for the AI endpoints (no Express dependency). */

export type Result<T> = { ok: true; value: T } | { ok: false; error: string };

type Bounds = readonly [min: number, max: number];

const PARAM_BOUNDS = {
  dryMass: [0.01, 1e6],
  propellantMass: [0, 1e6],
  thrust: [0, 1e8],
  exhaustVelocity: [0, 1e5],
  burnTime: [0, 1000],
  dragCoefficient: [0, 5],
  diameter: [0.001, 50],
  launchAngle: [0, 90],
  windSpeed: [0, 200],
  windDirection: [-360, 720],
  railLength: [0, 200],
} as const satisfies Record<string, Bounds>;

const SUMMARY_BOUNDS = {
  maxAltitude: [0, 1e9],
  apogeeTime: [0, 1e5],
  maxVelocity: [0, 1e6],
  maxMach: [0, 1e3],
  maxAcceleration: [0, 1e6],
  range: [-1e9, 1e9],
  flightDuration: [0, 1e5],
} as const satisfies Record<string, Bounds>;

const OPTIONAL_SUMMARY_BOUNDS = {
  railExitVelocity: [0, 1e4],
  impactVelocity: [0, 1e6],
  maxDynamicPressure: [0, 1e9],
  thrustToWeight: [0, 1e4],
} as const satisfies Record<string, Bounds>;

export const MAX_PROMPT_LENGTH = 1000;
export const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
export const ALLOWED_IMAGE_TYPES = ["image/png", "image/jpeg", "image/webp"] as const;

export interface OptimizeRequest {
  params: Record<keyof typeof PARAM_BOUNDS, number>;
  summary: Record<keyof typeof SUMMARY_BOUNDS, number> &
    Partial<Record<keyof typeof OPTIONAL_SUMMARY_BOUNDS, number>>;
  customPrompt: string;
}

export interface BlueprintRequest {
  imageBase64: string; // raw base64, no data-URL prefix
  mimeType: (typeof ALLOWED_IMAGE_TYPES)[number];
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function readNumbers<B extends Record<string, Bounds>>(
  source: Record<string, unknown>,
  bounds: B,
  label: string,
  optional = false
): Result<Partial<Record<keyof B, number>>> {
  const out: Partial<Record<keyof B, number>> = {};
  for (const key of Object.keys(bounds) as (keyof B & string)[]) {
    const raw = source[key];
    if (raw === undefined || raw === null) {
      if (optional) continue;
      return { ok: false, error: `${label}.${key} is required.` };
    }
    const n = typeof raw === "number" ? raw : NaN;
    const [min, max] = bounds[key];
    if (!Number.isFinite(n) || n < min || n > max) {
      return { ok: false, error: `${label}.${key} must be a number between ${min} and ${max}.` };
    }
    out[key] = n;
  }
  return { ok: true, value: out };
}

export function parseOptimizeRequest(body: unknown): Result<OptimizeRequest> {
  if (!isRecord(body)) return { ok: false, error: "Request body must be a JSON object." };
  if (!isRecord(body.params)) return { ok: false, error: "Missing rocket configuration parameters." };
  if (!isRecord(body.summary)) return { ok: false, error: "Missing trajectory telemetry summary." };

  const params = readNumbers(body.params, PARAM_BOUNDS, "params");
  if ("error" in params) return params;
  const summary = readNumbers(body.summary, SUMMARY_BOUNDS, "summary");
  if ("error" in summary) return summary;
  const extra = readNumbers(body.summary, OPTIONAL_SUMMARY_BOUNDS, "summary", true);
  if ("error" in extra) return extra;

  let customPrompt = "";
  if (body.customPrompt !== undefined && body.customPrompt !== null) {
    if (typeof body.customPrompt !== "string") return { ok: false, error: "customPrompt must be text." };
    if (body.customPrompt.length > MAX_PROMPT_LENGTH) {
      return { ok: false, error: `customPrompt must be at most ${MAX_PROMPT_LENGTH} characters.` };
    }
    customPrompt = body.customPrompt.trim();
  }

  return {
    ok: true,
    value: {
      params: params.value as OptimizeRequest["params"],
      summary: { ...summary.value, ...extra.value } as OptimizeRequest["summary"],
      customPrompt,
    },
  };
}

function detectImageType(bytes: Uint8Array): (typeof ALLOWED_IMAGE_TYPES)[number] | null {
  if (bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) {
    return "image/png";
  }
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return "image/jpeg";
  }
  if (
    bytes.length >= 12 &&
    String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" &&
    String.fromCharCode(...bytes.slice(8, 12)) === "WEBP"
  ) {
    return "image/webp";
  }
  return null;
}

export function parseBlueprintRequest(body: unknown): Result<BlueprintRequest> {
  if (!isRecord(body)) return { ok: false, error: "Request body must be a JSON object." };
  if (typeof body.imageBase64 !== "string" || body.imageBase64.length === 0) {
    return { ok: false, error: "Missing uploaded blueprint image payload." };
  }

  const cleaned = body.imageBase64.replace(/^data:image\/[a-z+.-]+;base64,/i, "").replace(/\s/g, "");
  if (cleaned.length > Math.ceil((MAX_IMAGE_BYTES * 4) / 3) + 8) {
    return { ok: false, error: `Image is too large (limit ${MAX_IMAGE_BYTES / 1024 / 1024} MB).` };
  }
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(cleaned)) {
    return { ok: false, error: "Image payload is not valid base64." };
  }

  // Check the real file signature instead of trusting the declared type.
  const head = Uint8Array.from(Buffer.from(cleaned.slice(0, 32), "base64"));
  const detected = detectImageType(head);
  if (!detected) {
    return { ok: false, error: "Unsupported image. Upload a PNG, JPEG or WebP file." };
  }

  return { ok: true, value: { imageBase64: cleaned, mimeType: detected } };
}
