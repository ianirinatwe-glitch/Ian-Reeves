/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { GoogleGenAI, Type } from "@google/genai";
import { config } from "./config";
import {
  BLUEPRINT_SYSTEM_INSTRUCTION,
  BLUEPRINT_USER_PROMPT,
  OPTIMIZE_SYSTEM_INSTRUCTION,
  buildOptimizePrompt,
} from "./prompts";
import type { BlueprintRequest, OptimizeRequest } from "./validation";

export class AiUnavailableError extends Error {}
export class AiTimeoutError extends Error {}

const client = config.geminiApiKey
  ? new GoogleGenAI({
      apiKey: config.geminiApiKey,
      httpOptions: { headers: { "User-Agent": "aistudio-build" } },
    })
  : null;

export const aiEnabled = client !== null;

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new AiTimeoutError("The AI service took too long to respond.")), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

function requireClient(): GoogleGenAI {
  if (!client) {
    throw new AiUnavailableError("GEMINI_API_KEY is not configured on the server.");
  }
  return client;
}

export interface OptimizeResponse {
  recommendation: string;
  groundingSources: { title: string; uri: string }[];
}

export async function optimizeFlight(request: OptimizeRequest): Promise<OptimizeResponse> {
  const ai = requireClient();

  const response = await withTimeout(
    ai.models.generateContent({
      model: config.geminiModel,
      contents: buildOptimizePrompt(request),
      config: {
        systemInstruction: OPTIMIZE_SYSTEM_INSTRUCTION,
        tools: [{ googleSearch: {} }],
      },
    }),
    config.geminiTimeoutMs
  );

  const chunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
  const seen = new Set<string>();
  const groundingSources: { title: string; uri: string }[] = [];
  for (const chunk of chunks) {
    const uri = chunk.web?.uri;
    if (!uri || seen.has(uri) || !/^https?:\/\//i.test(uri)) continue;
    seen.add(uri);
    groundingSources.push({ title: chunk.web?.title || uri, uri });
  }

  return {
    recommendation: response.text || "The AI service returned no recommendation. Try again with different priorities.",
    groundingSources,
  };
}

const BLUEPRINT_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    dryMass: { type: Type.NUMBER, description: "Structural dry mass in kg" },
    propellantMass: { type: Type.NUMBER, description: "Propellant mass in kg" },
    thrust: { type: Type.NUMBER, description: "Average motor thrust in N" },
    burnTime: { type: Type.NUMBER, description: "Burn duration in s" },
    diameter: { type: Type.NUMBER, description: "Maximum body diameter in m" },
    length: { type: Type.NUMBER, description: "Total body length in m" },
    noseconeLength: { type: Type.NUMBER, description: "Nose cone length in m" },
    noseconeType: {
      type: Type.STRING,
      description: "Nose cone geometry",
      enum: ["ogive", "conical", "karman", "elliptical"],
    },
    finSpan: { type: Type.NUMBER, description: "Fin span from the body wall in m" },
    finRootChord: { type: Type.NUMBER, description: "Fin root chord in m" },
    finTipChord: { type: Type.NUMBER, description: "Fin tip chord in m" },
    numFins: { type: Type.INTEGER, description: "Number of fins (3 or 4)" },
    dragCoefficient: { type: Type.NUMBER, description: "Estimated baseline drag coefficient" },
    explanation: { type: Type.STRING, description: "Short engineering analysis; state which values were estimated." },
  },
  required: [
    "dryMass", "propellantMass", "thrust", "burnTime", "diameter", "length",
    "noseconeLength", "noseconeType", "finSpan", "finRootChord", "finTipChord",
    "numFins", "dragCoefficient", "explanation",
  ],
};

export async function extractBlueprint(request: BlueprintRequest): Promise<Record<string, unknown>> {
  const ai = requireClient();

  const response = await withTimeout(
    ai.models.generateContent({
      model: config.geminiModel,
      contents: [
        { inlineData: { mimeType: request.mimeType, data: request.imageBase64 } },
        { text: BLUEPRINT_USER_PROMPT },
      ],
      config: {
        systemInstruction: BLUEPRINT_SYSTEM_INSTRUCTION,
        responseMimeType: "application/json",
        responseSchema: BLUEPRINT_SCHEMA,
      },
    }),
    config.geminiTimeoutMs
  );

  const parsed: unknown = JSON.parse((response.text || "{}").trim());
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    throw new Error("The AI service returned an unexpected blueprint format.");
  }
  return sanitizeBlueprint(parsed as Record<string, unknown>);
}

/** Keeps only finite, positive numbers for geometry so the 3D viewer cannot be fed garbage. */
function sanitizeBlueprint(raw: Record<string, unknown>): Record<string, unknown> {
  const positive = (v: unknown, fallback: number): number =>
    typeof v === "number" && Number.isFinite(v) && v > 0 ? v : fallback;
  const nose = ["ogive", "conical", "karman", "elliptical"];

  return {
    dryMass: positive(raw.dryMass, 10),
    propellantMass: positive(raw.propellantMass, 5),
    thrust: positive(raw.thrust, 1000),
    burnTime: positive(raw.burnTime, 5),
    diameter: positive(raw.diameter, 0.1),
    length: positive(raw.length, 1.5),
    noseconeLength: positive(raw.noseconeLength, 0.3),
    noseconeType: typeof raw.noseconeType === "string" && nose.includes(raw.noseconeType) ? raw.noseconeType : "ogive",
    finSpan: positive(raw.finSpan, 0.1),
    finRootChord: positive(raw.finRootChord, 0.2),
    finTipChord: positive(raw.finTipChord, 0.1),
    numFins: raw.numFins === 3 ? 3 : 4,
    dragCoefficient: Math.min(2, positive(raw.dragCoefficient, 0.45)),
    explanation: typeof raw.explanation === "string" ? raw.explanation.slice(0, 4000) : "",
  };
}
