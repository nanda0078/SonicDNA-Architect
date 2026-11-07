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
  const model = customModel?.trim() || getStoredModel() || DEFAULT_GEMINI_MODEL;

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

  try {
    const parts: any[] = [{ text: prompt }];
    if (base64Audio) {
      parts.push({
        inlineData: {
          mimeType: mimeType || "audio/mpeg",
          data: base64Audio
        }
      });
    }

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
    console.error("Gemini Analysis Error:", error);
    const msg = error?.message || "Failed to perform AI analysis on the track.";
    throw new Error(msg);
  }
}
