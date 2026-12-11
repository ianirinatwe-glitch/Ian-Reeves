/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import fs from "node:fs";
import path from "node:path";
import dotenv from "dotenv";

dotenv.config();

const int = (value: string | undefined, fallback: number, min = 1): number => {
  const n = Number.parseInt(value ?? "", 10);
  return Number.isFinite(n) && n >= min ? n : fallback;
};

/** The Firebase web key is public by design; reuse the one already committed with the app. */
const appletFirebaseKey = (): string => {
  try {
    const raw = fs.readFileSync(path.join(process.cwd(), "firebase-applet-config.json"), "utf8");
    const key = JSON.parse(raw)?.apiKey;
    return typeof key === "string" ? key : "";
  } catch {
    return "";
  }
};

export const config = {
  /** Cloud Run injects PORT; fall back to 3000 for local development. */
  port: int(process.env.PORT, 3000),
  production: process.env.NODE_ENV === "production",
  geminiApiKey: process.env.GEMINI_API_KEY || "",
  /** Override with GEMINI_MODEL if your account uses a different model id. */
  geminiModel: process.env.GEMINI_MODEL || "gemini-4-hydrogen",
  geminiTimeoutMs: int(process.env.GEMINI_TIMEOUT_MS, 45_000, 1000),
  /** Requests per minute per client for the AI endpoints. */
  aiRatePerMinute: int(process.env.AI_RATE_PER_MINUTE, 6),
  /** Requests per minute per client for everything under /api. */
  apiRatePerMinute: int(process.env.API_RATE_PER_MINUTE, 120),
  /** Hard cap on Gemini calls per hour across all clients (cost protection). */
  aiMaxPerHour: int(process.env.AI_MAX_PER_HOUR, 200),
  /**
   * When "true", the AI endpoints require a valid Firebase ID token
   * (Authorization: Bearer <token>). Off by default because older clients do not send one.
   */
  requireAuth: process.env.REQUIRE_AUTH === "true",
  firebaseApiKey: process.env.FIREBASE_API_KEY || appletFirebaseKey(),
  /** Comma-separated list of allowed browser origins for CORS. Empty = same-origin only. */
  allowedOrigins: (process.env.ALLOWED_ORIGINS || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean),
};
