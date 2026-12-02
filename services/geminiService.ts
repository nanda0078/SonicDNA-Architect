import { GoogleGenAI, Type } from "@google/genai";
import { MusicAnalysis } from "../types";

export const DEFAULT_GEMINI_MODEL = "gemini-3.8-flash";

export function getStoredApiKey(): string {
  return localStorage.getItem("GEMINI_API_KEY") || 
         (typeof process !== "undefined" ? process.env?.API_KEY || process.env?.GEMINI_API_KEY || "" : "");
}

export function setStoredApiKey(key: string): void {
  if (key) {
    localStorage.setItem("GEMINI_API_KEY", key.trim());
  } else {
    localStorage.removeItem("GEMINI_API_KEY");
  }
}

export function getStoredModel(): string {
  return localStorage.getItem("GEMINI_MODEL") || DEFAULT_GEMINI_MODEL;
}

export function setStoredModel(model: string): void {
  if (model) {
    localStorage.setItem("GEMINI_MODEL", model.trim());
  }
}

export interface GeminiModelInfo {
  id: string;
  displayName: string;
}

export async function fetchAvailableGeminiModels(
  customApiKey?: string
): Promise<GeminiModelInfo[]> {
  const activeKey = customApiKey?.trim() || getStoredApiKey();
  if (!activeKey || activeKey === "PLACEHOLDER_API_KEY") {
    throw new Error("Masukkan Gemini API Key terlebih dahulu.");
  }

  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models?pageSize=100&key=${encodeURIComponent(activeKey)}`
  );

  if (!response.ok) {
    let errMsg = `Gagal memeriksa model (HTTP ${response.status})`;
    try {
      const errData = await response.json();
      if (errData?.error?.message) {
        errMsg = errData.error.message;
      }
    } catch {
      // ignore json parse error
    }
    throw new Error(errMsg);
  }

  const data = await response.json();
  const rawModels: any[] = Array.isArray(data?.models) ? data.models : [];

  const excludedKeywords = [
    "tts",
    "image",
    "imagen",
    "robotics",
    "computer-use",
    "deep-research",
    "live",
    "native-audio",
    "embedding",
    "customtools",
    "pro-vision",
    "gemini-1.0",
    "aqa",
  ];

  const filtered = rawModels
    .filter((m) => {
      const methods: string[] = m.supportedGenerationMethods || [];
      const id = (m.name || "").replace(/^models\//, "").toLowerCase();
      if (!methods.includes("generateContent")) return false;
      if (!id.startsWith("gemini-")) return false;
      if (id === "gemini-pro") return false;
      if (!/(flash|pro)/.test(id)) return false;
      if (excludedKeywords.some((kw) => id.includes(kw))) return false;
      return true;
    })
    .map((m) => ({
      id: (m.name || "").replace(/^models\//, ""),
      displayName: m.displayName || (m.name || "").replace(/^models\//, ""),
    }))
    .sort((a, b) => {
      // Prioritize flash over pro for speed/audio, and newer versions first
      if (a.id === DEFAULT_GEMINI_MODEL) return -1;
      if (b.id === DEFAULT_GEMINI_MODEL) return 1;
      return b.id.localeCompare(a.id);
    });

  if (filtered.length === 0) {
    throw new Error("Tidak ditemukan model Gemini (Flash/Pro) yang mendukung analisis audio & JSON untuk API key ini.");
  }

  return filtered;
}

export interface ApiKeyTestResult {
  model: string;
  primaryModel: string;
  fallbackUsed: boolean;
  latencyMs: number;
}

function isRetryableModelError(error: any): boolean {
  const msg = String(error?.message || error || "");
  return (
    msg.includes("503") ||
    msg.includes("UNAVAILABLE") ||
    msg.toLowerCase().includes("high demand") ||
    msg.includes("429") ||
    msg.includes("RESOURCE_EXHAUSTED") ||
    msg.toLowerCase().includes("quota") ||
    msg.includes("404") ||
    msg.includes("NOT_FOUND")
  );
}

async function buildModelFallbackChain(
  primaryModel: string,
  apiKey: string
): Promise<string[]> {
  const staticFallbacks = [
    "gemini-3.8-flash",
    "gemini-3.5-flash",
    "gemini-3.1-flash",
    "gemini-2.5-flash",
    "gemini-2.0-flash",
    "gemini-3.1-pro",
    "gemini-2.5-pro",
    "gemini-1.5-flash",
  ];

  let discovered: string[] = [];
  try {
    const live = await fetchAvailableGeminiModels(apiKey);
    // Prioritize flash models over pro for speed
    const flash = live.filter((m) => m.id.includes("flash")).map((m) => m.id);
    const other = live.filter((m) => !m.id.includes("flash")).map((m) => m.id);
    discovered = [...flash, ...other];
  } catch {
    // If listing fails, fall back to static list
  }

  const combined = [primaryModel, ...discovered, ...staticFallbacks];
  return Array.from(new Set(combined)).slice(0, 6);
}

export async function testGeminiApiKey(
  customApiKey?: string,
  customModel?: string
): Promise<ApiKeyTestResult> {
  const activeKey = customApiKey?.trim() || getStoredApiKey();
  if (!activeKey || activeKey === "PLACEHOLDER_API_KEY") {
    throw new Error("Masukkan Gemini API Key terlebih dahulu.");
  }

  const primaryModel = customModel?.trim() || getStoredModel() || DEFAULT_GEMINI_MODEL;
  const ai = new GoogleGenAI({ apiKey: activeKey });
  const candidates = await buildModelFallbackChain(primaryModel, activeKey);

  let lastError: any = null;
  for (const candidate of candidates) {
    const start = Date.now();
    try {
      await ai.models.generateContent({
        model: candidate,
        contents: "Reply with OK",
        config: {
          maxOutputTokens: 5,
        },
      });
      return {
        model: candidate,
        primaryModel,
        fallbackUsed: candidate !== primaryModel,
        latencyMs: Date.now() - start,
      };
    } catch (error: any) {
      lastError = error;
      if (!isRetryableModelError(error)) {
        // Non-retryable error (e.g., 400 API_KEY_INVALID) -> stop immediately
        throw new Error(error?.message || "Uji koneksi API Key gagal.");
      }
      console.warn(`Model ${candidate} unavailable/rate-limited, trying fallback...`, error?.message);
    }
  }

  throw new Error(lastError?.message || "Semua model sedang sibuk atau tidak tersedia.");
}

export async function analyzeMusicWithGemini(
  filename: string,
  base64Audio?: string,
  mimeType: string = "audio/mpeg",
  customApiKey?: string,
  customModel?: string
): Promise<MusicAnalysis> {
  const activeKey = customApiKey?.trim() || getStoredApiKey();

  if (!activeKey || activeKey === "PLACEHOLDER_API_KEY") {
    throw new Error(
      "Missing Gemini API Key. Please configure your API key in Settings or in .env.local."
    );
  }

  const ai = new GoogleGenAI({ apiKey: activeKey });
  const primaryModel = customModel?.trim() || getStoredModel() || DEFAULT_GEMINI_MODEL;

  const prompt = `
    You are a world-class Senior Music Producer and Audio Processing Engineer. 
    Analyze the following music data (File: ${filename}) and provide a professional, highly detailed musicological breakdown.
    
    If audio data is provided, use it to infer deep characteristics. 
    If not, infer from the context and common music production patterns.

    Return the analysis in a strictly structured JSON format matching this schema:
    - songStructure: Timeline breakdown (e.g. Intro -> Verse -> Chorus)
    - tempoRhythm: BPM, meter, and groove description
    - harmonyDna: Key, scale, and chord progression style
    - melodyStyle: Intervals, density, and range
    - soundDesign: Instrumentation, textures, and synth details
    - vocalProfile: Tone, delivery, and processing
    - mixingStyle: Spatiality, dynamics, and EQ characteristics
    - styleRecreationGuide: A comprehensive narrative prompt (approx 150 words) that can be used in AI music generators like Suno/Udio to recreate this vibe.
    - genre: Main genre and sub-genres
    - mood: Emotional atmosphere
    - energy: Low, Medium, High, Rising, or Falling
  `;

  const parts: any[] = [{ text: prompt }];
  if (base64Audio) {
    parts.push({
      inlineData: {
        mimeType: mimeType || "audio/mpeg",
        data: base64Audio
      }
    });
  }

  const candidates = await buildModelFallbackChain(primaryModel, activeKey);
  let lastError: any = null;

  for (const model of candidates) {
    try {
      const response = await ai.models.generateContent({
        model,
        contents: { parts },
        config: {
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              songStructure: { type: Type.STRING },
              tempoRhythm: { type: Type.STRING },
              harmonyDna: { type: Type.STRING },
              melodyStyle: { type: Type.STRING },
              soundDesign: { type: Type.STRING },
              vocalProfile: { type: Type.STRING },
              mixingStyle: { type: Type.STRING },
              styleRecreationGuide: { type: Type.STRING },
              genre: { type: Type.STRING },
              mood: { type: Type.STRING },
              energy: { 
                type: Type.STRING,
                enum: ["Low", "Medium", "High", "Rising", "Falling"]
              }
            },
            required: [
              "songStructure", "tempoRhythm", "harmonyDna", "melodyStyle", 
              "soundDesign", "vocalProfile", "mixingStyle", "styleRecreationGuide", 
              "genre", "mood", "energy"
            ]
          }
        }
      });

      const text = response.text || "{}";
      const result = JSON.parse(text);
      return result as MusicAnalysis;
    } catch (error: any) {
      lastError = error;
      if (!isRetryableModelError(error)) {
        console.error("Gemini Analysis Error:", error);
        throw new Error(error?.message || "Failed to perform AI analysis on the track.");
      }
      console.warn(`Analysis fallback from ${model} due to transient error:`, error?.message);
    }
  }

  console.error("Gemini Analysis Error (all models exhausted):", lastError);
  throw new Error(lastError?.message || "Failed to perform AI analysis on the track.");
}
