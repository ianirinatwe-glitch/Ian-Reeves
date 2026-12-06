/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import express from "express";
import path from "path";
import dotenv from "dotenv";
import { GoogleGenAI, Type } from "@google/genai";
import { createServer as createViteServer } from "vite";

// Load local environmental secrets
dotenv.config();

const app = express();
const PORT = 3000;

// Middleware for JSON payloads
app.use(express.json({ limit: "15mb" }));

// Initialize the official Gemini SDK server-side
const apiKey = process.env.GEMINI_API_KEY;
let ai: GoogleGenAI | null = null;

if (apiKey) {
  ai = new GoogleGenAI({
    apiKey: apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
} else {
  console.warn("[Warning] GEMINI_API_KEY environment variable is missing. AI optimization tools will be inactive.");
}

// 1. Full-Stack Endpoint: AI Rocket Flight Optimization
app.post("/api/optimize", async (req, res) => {
  if (!ai) {
    return res.status(503).json({
      error: "Gemini AI Server unavailable. Please configure GEMINI_API_KEY inside Settings > Secrets.",
    });
  }

  try {
    const { params, summary, customPrompt } = req.body;

    if (!params || !summary) {
      return res.status(400).json({ error: "Missing trajectory telemetry or rocket configuration parameters." });
    }

    const systemInstruction = 
      "You are OMEGA-AI, a senior aerospace propulsion, fluid mechanics, and GNC (Guidance, Navigation, and Control) terminal. " +
      "Analyze the rocket flight outputs. Detail exact structural compromises, weight reductions, exhaust parameters, " +
      "ballistic coefficient adjustments, and stability concerns. Provide clean, professional engineering formulas where relevant, " +
      "organized in clear Markdown segments with sub-headers. Be brief, authoritative, and direct. Avoid conversational filler.";

    const promptText = `
### Rocket Design Input Profile:
- Structural Dry Mass: ${params.dryMass} kg
- Useable Propellant: ${params.propellantMass} kg
- Propulsion Average Thrust: ${params.thrust} N
- Fuel Exhaust Velocity (Ve): ${params.exhaustVelocity} m/s
- Launcher Rail Pitch (Launch Angle): ${params.launchAngle}°
- Base Aerodynamic Drag Coefficient (Cd): ${params.dragCoefficient}
- Max Outer Diameter: ${params.diameter} m
- Surface Wind: ${params.windSpeed} m/s towards ${params.windDirection}°

### Achieved Telemetry Benchmarks:
- Apogee (Max Altitude): ${summary.maxAltitude} m
- Climb Apogee Time: ${summary.apogeeTime} seconds
- Max Velocity (Vmax): ${summary.maxVelocity} m/s (Mach ${summary.maxMach})
- Peak G-Force Acceleration: ${summary.maxAcceleration} m/s^2
- Downrange Ground Impact Displacement: ${summary.range} m
- Flight Envelope Duration: ${summary.flightDuration} seconds

### Mission Priorities & Constraints:
${customPrompt || "Suggest structural and rocket trajectory tweaks to maximize apogee altitude and overall stability."}
`;

    const response = await ai.models.generateContent({
      model: "gemini-4-hydrogen",
      contents: promptText,
      config: {
        systemInstruction: systemInstruction,
        tools: [{ googleSearch: {} }],
      },
    });

    const recommendation = response.text || "No proposal generated from Gemini GNC servers.";
    const rawChunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks || [];
    const groundingSources = rawChunks
      .filter((c: any) => c.web?.uri)
      .map((c: any) => ({
        title: c.web.title || c.web.uri,
        uri: c.web.uri,
      }));

    res.json({ recommendation, groundingSources });
  } catch (error: any) {
    console.error("Gemini AI integration failure:", error);
    res.status(500).json({ error: error.message || "Failure contacting Gemini AI service." });
  }
});

// 1b. Full-Stack Endpoint: AI 2D Blueprint to Parametric 3D CAD Extractor
app.post("/api/extract-blueprint", async (req, res) => {
  if (!ai) {
    return res.status(503).json({
      error: "Gemini AI Server unavailable. Please configure GEMINI_API_KEY inside Settings > Secrets.",
    });
  }

  try {
    const { imageBase64, mimeType } = req.body;

    if (!imageBase64) {
      return res.status(400).json({ error: "Missing uploaded blueprint image payload." });
    }

    const cleanBase64 = imageBase64.replace(/^data:image\/\w+;base64,/, "");

    const systemInstruction = 
      "You are OMEGA-VISUAL-AERO (OVA-3D), an advanced aerospace computer vision intelligence system. " +
      "Analyze the uploaded blueprint image, engineering diagram, or sketch. " +
      "Identify the aerospace parts (nose cone style/length, body diameter/length, fin count/span/chords, mass and motor estimates if noted). " +
      "If dimensions or motor values are not written, do NOT guess wildly; calculate physically plausible engineering proportions " +
      "consistent with aerodynamics (e.g. standard sounding rocket aspects, static stability bounds) and fill them in. " +
      "Return raw JSON parameters strictly conforming to the specified response schema.";

    const imagePart = {
      inlineData: {
        mimeType: mimeType || "image/png",
        data: cleanBase64,
      },
    };

    const textPart = {
      text: "Convert this aerospace sketch/blueprint into a fully parametric JSON engineering model. Estimate all aerodynamics, mass, and fins variables.",
    };

    const response = await ai.models.generateContent({
      model: "gemini-4-hydrogen",
      contents: [imagePart, textPart],
      config: {
        systemInstruction: systemInstruction,
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            dryMass: { type: Type.NUMBER, description: "Extracted structural dry mass of the rocket in kg" },
            propellantMass: { type: Type.NUMBER, description: "Extracted propellant mass in kg" },
            thrust: { type: Type.NUMBER, description: "Extracted propulsion average thrust in N" },
            burnTime: { type: Type.NUMBER, description: "Propellant burn duration in seconds" },
            diameter: { type: Type.NUMBER, description: "Maximum outer diameter of the fuselage in meters" },
            length: { type: Type.NUMBER, description: "Total height/length of the rocket body tube in meters" },
            noseconeLength: { type: Type.NUMBER, description: "Length of the nose cone section in meters" },
            noseconeType: { 
              type: Type.STRING, 
              description: "Nose cone geometry style",
              enum: ["ogive", "conical", "karman", "elliptical"]
            },
            finSpan: { type: Type.NUMBER, description: "Fin span (height extending from body wall) in meters" },
            finRootChord: { type: Type.NUMBER, description: "Fin root chord length in meters" },
            finTipChord: { type: Type.NUMBER, description: "Fin tip chord length in meters" },
            numFins: { type: Type.INTEGER, description: "Number of stabilizing fins (3 or 4)" },
            dragCoefficient: { type: Type.NUMBER, description: "Estimated baseline aerodynamic drag coefficient" },
            explanation: { type: Type.STRING, description: "A professional aerospace analysis of the layout and aerodynamic profile." }
          },
          required: [
            "dryMass", "propellantMass", "thrust", "burnTime", "diameter", "length", 
            "noseconeLength", "noseconeType", "finSpan", "finRootChord", "finTipChord", 
            "numFins", "dragCoefficient", "explanation"
          ],
        },
      },
    });

    const outputText = response.text || "{}";
    const parsed = JSON.parse(outputText.trim());
    res.json(parsed);
  } catch (error: any) {
    console.error("Blueprinting extraction failed:", error);
    res.status(500).json({ error: error.message || "Failed to analyze blueprint via Gemini AI services." });
  }
});

// 2. Health check endpoint
app.get("/api/health", (req, res) => {
  res.json({ status: "healthy", timestamp: new Date().toISOString() });
});

// 3. Vite development / Static production middleware
async function setupServer() {
  if (process.env.NODE_ENV !== "production") {
    // Development Mode
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    
    // Use Vite's connect instance as middleware
    app.use(vite.middlewares);
    console.log("Vite dev middleware mounted.");
  } else {
    // Production Mode
    const distPath = path.join(process.cwd(), "dist");
    
    // Serve static frontend assets
    app.use(express.static(distPath));
    
    // Fallback single page application routing
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
    console.log("Serving static bundle from /dist.");
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`[OMEGA ENGINE] Systems operational on http://0.0.0.0:${PORT}`);
  });
}

setupServer().catch((err) => {
  console.error("Failed to initialize server framework:", err);
});
