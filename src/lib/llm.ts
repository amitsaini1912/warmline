// Thin client for a local Ollama server. Everything that uses it has a non-LLM fallback,
// so the app still works on a host where Ollama isn't running (e.g. the Vercel demo).

const OLLAMA_URL = process.env.OLLAMA_URL || "http://localhost:11434";
const MODEL = process.env.OLLAMA_MODEL || "qwen2.5:3b";

let cached: { ok: boolean; at: number } | null = null;

export async function llmAvailable(): Promise<boolean> {
  if (process.env.DISABLE_LLM === "1") return false;
  if (cached && Date.now() - cached.at < 30_000) return cached.ok;
  try {
    const res = await fetch(`${OLLAMA_URL}/api/tags`, { signal: AbortSignal.timeout(1500) });
    const json = (await res.json()) as { models?: { name: string }[] };
    const ok = res.ok && !!json.models?.some((m) => m.name.startsWith(MODEL.split(":")[0]));
    cached = { ok, at: Date.now() };
  } catch {
    cached = { ok: false, at: Date.now() };
  }
  return cached.ok;
}

export function modelName() {
  return MODEL;
}

/** Ask the model for JSON. Returns null on any failure so callers can fall back. */
export async function llmJson<T>(system: string, user: string, timeoutMs = 60_000): Promise<T | null> {
  if (!(await llmAvailable())) return null;
  try {
    const res = await fetch(`${OLLAMA_URL}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: AbortSignal.timeout(timeoutMs),
      body: JSON.stringify({
        model: MODEL,
        stream: false,
        format: "json",
        options: { temperature: 0.4 },
        messages: [
          { role: "system", content: system },
          { role: "user", content: user },
        ],
      }),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { message?: { content?: string } };
    return JSON.parse(data.message?.content ?? "") as T;
  } catch (err) {
    console.warn("[llm] failed, falling back:", (err as Error).message);
    return null;
  }
}
