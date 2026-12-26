// One small function to ask a free AI service. Returns null if none is set up or all fail.
const providers = [
  { key: process.env.GEMINI_API_KEY, url: "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions",
    model: process.env.GEMINI_MODEL || "gemini-3.5-flash-lite", extra: {} },
  { key: process.env.GROQ_API_KEY, url: "https://api.groq.com/openai/v1/chat/completions",
    model: process.env.GROQ_MODEL || "openai/gpt-oss-20b", extra: { reasoning_effort: "low" } },
].filter((p) => p.key);

const restingUntil = new Map<string, number>();   // skip a provider for a minute after "too many requests"
export const aiAvailable = providers.length > 0;

export async function askAi(system: string, user: string, timeoutMs = 4000): Promise<string | null> {
  for (const p of providers) {
    if ((restingUntil.get(p.url) ?? 0) > Date.now()) continue;
    try {
      const res = await fetch(p.url, {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${p.key}` },
        body: JSON.stringify({ model: p.model, max_tokens: 500, ...p.extra,
          messages: [{ role: "system", content: system }, { role: "user", content: user }] }),
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (res.status === 429) restingUntil.set(p.url, Date.now() + 60000);
      if (!res.ok) { console.warn(`AI ${p.model}: HTTP ${res.status}`); continue; }
      const text = ((await res.json()) as any).choices?.[0]?.message?.content?.trim();
      if (text) return text;
    } catch (err) {
      console.warn(`AI ${p.model}: ${(err as Error).message}`);
    }
  }
  return null;
}
