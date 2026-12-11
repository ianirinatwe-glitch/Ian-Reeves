/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import express, { type NextFunction, type Request, type Response } from "express";
import path from "path";
import { config } from "./server/config";
import { HourlyBudget, SlidingWindowLimiter } from "./server/rateLimit";
import { parseBlueprintRequest, parseOptimizeRequest } from "./server/validation";
import { extractBlueprint, optimizeFlight, aiEnabled, AiTimeoutError, AiUnavailableError } from "./server/gemini";
import { extractBearerToken, verifyFirebaseToken } from "./server/auth";

const app = express();
app.disable("x-powered-by");
// Cloud Run terminates TLS in front of the container; trust one proxy hop for the client IP.
app.set("trust proxy", 1);

const apiLimiter = new SlidingWindowLimiter(config.apiRatePerMinute, 60_000);
const aiLimiter = new SlidingWindowLimiter(config.aiRatePerMinute, 60_000);
const aiBudget = new HourlyBudget(config.aiMaxPerHour);

/* ----------------------------------------------------------------- headers */

app.use((req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "SAMEORIGIN");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  if (config.production) {
    res.setHeader("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
  }

  const origin = req.headers.origin;
  if (origin && config.allowedOrigins.includes(origin)) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Vary", "Origin");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
    res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  }
  if (req.method === "OPTIONS") {
    res.sendStatus(204);
    return;
  }
  next();
});

/* ------------------------------------------------------------ rate limiting */

function limit(limiter: SlidingWindowLimiter, message: string) {
  return (req: Request, res: Response, next: NextFunction) => {
    const decision = limiter.hit(req.ip || "unknown");
    res.setHeader("X-RateLimit-Remaining", String(decision.remaining));
    if (!decision.allowed) {
      res.setHeader("Retry-After", String(decision.retryAfterSeconds));
      res.status(429).json({ error: message, retryAfterSeconds: decision.retryAfterSeconds });
      return;
    }
    next();
  };
}

app.use("/api", limit(apiLimiter, "Too many requests. Please slow down."));

/* ------------------------------------------------------------------ AI gate */

async function aiGate(req: Request, res: Response, next: NextFunction) {
  if (!aiEnabled) {
    res.status(503).json({ error: "AI features are not configured on this server." });
    return;
  }

  if (config.requireAuth) {
    const token = extractBearerToken(req.headers.authorization);
    const uid = token ? await verifyFirebaseToken(token) : null;
    if (!uid) {
      res.status(401).json({ error: "Please sign in to use AI features." });
      return;
    }
  }

  next();
}

/** Called after validation so malformed requests never consume the shared hourly budget. */
function takeBudget(res: Response): boolean {
  if (aiBudget.tryConsume()) return true;
  res.status(429).json({ error: "The hourly AI quota has been reached. Please try again later." });
  return false;
}

const aiLimit = limit(aiLimiter, "AI requests are limited. Please wait a moment and try again.");

function handleAiError(error: unknown, res: Response, what: string) {
  if (error instanceof AiUnavailableError) {
    res.status(503).json({ error: "AI features are not configured on this server." });
  } else if (error instanceof AiTimeoutError) {
    res.status(504).json({ error: "The AI service took too long to respond. Please try again." });
  } else {
    // Log details server-side only; never return provider internals to the browser.
    console.error(`[AI] ${what} failed:`, error);
    res.status(502).json({ error: `${what} failed. Please try again in a moment.` });
  }
}

/* --------------------------------------------------------------- AI routes */

app.post("/api/optimize", express.json({ limit: "100kb" }), aiLimit, aiGate, async (req, res) => {
  const parsed = parseOptimizeRequest(req.body);
  if ("error" in parsed) {
    res.status(400).json({ error: parsed.error });
    return;
  }
  if (!takeBudget(res)) return;
  try {
    res.json(await optimizeFlight(parsed.value));
  } catch (error) {
    handleAiError(error, res, "Flight optimization");
  }
});

app.post("/api/extract-blueprint", express.json({ limit: "12mb" }), aiLimit, aiGate, async (req, res) => {
  const parsed = parseBlueprintRequest(req.body);
  if ("error" in parsed) {
    res.status(400).json({ error: parsed.error });
    return;
  }
  if (!takeBudget(res)) return;
  try {
    res.json(await extractBlueprint(parsed.value));
  } catch (error) {
    handleAiError(error, res, "Blueprint analysis");
  }
});

app.get("/api/health", (_req, res) => {
  res.json({
    status: "healthy",
    timestamp: new Date().toISOString(),
    ai: { enabled: aiEnabled, model: aiEnabled ? config.geminiModel : null, authRequired: config.requireAuth },
  });
});

app.use("/api", (_req, res) => {
  res.status(404).json({ error: "Not found." });
});

// Body-parser and other errors: a clean JSON response instead of an HTML stack trace.
app.use((err: Error & { status?: number; type?: string }, _req: Request, res: Response, _next: NextFunction) => {
  if (err.type === "entity.too.large") {
    res.status(413).json({ error: "Request is too large." });
  } else if (err.type === "entity.parse.failed") {
    res.status(400).json({ error: "Request body is not valid JSON." });
  } else {
    console.error("[Server] Unhandled error:", err);
    res.status(err.status && err.status < 600 ? err.status : 500).json({ error: "Internal server error." });
  }
});

/* ------------------------------------------------------------- front end */

async function start() {
  if (!config.production) {
    const { createServer } = await import("vite");
    const vite = await createServer({ server: { middlewareMode: true }, appType: "spa" });
    app.use(vite.middlewares);
    console.log("[OMEGA] Vite dev middleware mounted.");
  } else {
    const dist = path.join(process.cwd(), "dist");
    app.use(express.static(dist, { maxAge: "1h", index: false }));
    app.get("*", (_req, res) => res.sendFile(path.join(dist, "index.html")));
    console.log("[OMEGA] Serving static bundle from /dist.");
  }

  if (!aiEnabled) {
    console.warn("[OMEGA] GEMINI_API_KEY is not set: AI endpoints will return 503.");
  }
  if (config.requireAuth && !config.firebaseApiKey) {
    console.warn("[OMEGA] REQUIRE_AUTH=true but FIREBASE_API_KEY is missing: AI requests will be rejected.");
  }

  const httpServer = app.listen(config.port, "0.0.0.0", () => {
    console.log(`[OMEGA] Systems operational on http://0.0.0.0:${config.port}`);
  });

  // Cloud Run sends SIGTERM before stopping an instance: finish in-flight requests first.
  process.on("SIGTERM", () => {
    console.log("[OMEGA] SIGTERM received, shutting down.");
    httpServer.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 8000).unref();
  });
}

start().catch((err) => {
  console.error("[OMEGA] Failed to start server:", err);
  process.exit(1);
});
