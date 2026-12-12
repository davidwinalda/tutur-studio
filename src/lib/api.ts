export const API_BASE = "https://davidwinalda94--tutur-studio-studio-web.us-east.modal.run";

export type Guard = { safety: string[]; style: string[]; checked: number } | { error: string };
export type ModelAnswer = { text: string; seconds: number; guard: Guard };
export type TuturLmRewriteResult =
  | { blocked: true; draft_guard: Guard }
  | { blocked: false; draft_guard: Guard; tuturlm: ModelAnswer };
export type BaseRewriteResult = { blocked: false; base: ModelAnswer };
export type WriteResult =
  | { blocked: true; draft_guard: Guard }
  | { blocked: false; draft: ModelAnswer };

type RewriteRequest = { text: string; brief: string; seed: number; model: "tuturlm" | "base" };

const TIMEOUT_MS = 180_000;

async function fetchWithTimeout(url: string, init: RequestInit = {}) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    return await fetch(url, { ...init, signal: ctrl.signal });
  } finally {
    clearTimeout(t);
  }
}

async function post<T>(path: string, body: unknown): Promise<T> {
  let r: Response;
  try {
    r = await fetchWithTimeout(`${API_BASE}${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch {
    throw new Error("Gagal menghubungi model. Coba lagi sebentar lagi.");
  }
  if (r.status === 413) throw new Error("Maksimal 2000 karakter.");
  if (r.status === 429) {
    const j = (await r.json().catch(() => ({}))) as { detail?: unknown };
    throw new Error(typeof j.detail === "string" ? j.detail : "Terlalu banyak permintaan. Coba lagi sebentar lagi.");
  }
  if (!r.ok) throw new Error("Gagal menghubungi model. Coba lagi sebentar lagi.");
  return (await r.json()) as T;
}

export function warmUp(): Promise<boolean> {
  return (async () => {
    for (let i = 0; i < 2; i++) {
      try {
        const r = await fetchWithTimeout(`${API_BASE}/health`);
        if (r.ok) {
          const j = (await r.json()) as { ok?: boolean };
          if (j.ok) return true;
        }
      } catch {
        /* retry */
      }
    }
    return false;
  })();
}

export function rewrite(body: RewriteRequest & { model: "tuturlm" }): Promise<TuturLmRewriteResult>;
export function rewrite(body: RewriteRequest & { model: "base" }): Promise<BaseRewriteResult>;
export function rewrite(body: RewriteRequest): Promise<TuturLmRewriteResult | BaseRewriteResult> {
  return post("/rewrite", body);
}

export function write(body: { brief: string; seed: number }): Promise<WriteResult> {
  return post("/write", body);
}

const BADGE_ID: Record<string, string> = {
  "AI layout in social or chat text": "Tata letak khas AI",
  "Hype and shouting": "Hype berlebihan",
  "Template hooks and endings": "Pembuka/penutup template",
  "Template hooks, sign-offs and fake hype": "Pembuka/penutup template",
  "Brochure clichés": "Klise brosur",
  "Explains instead of shows": "Menjelaskan, bukan menunjukkan",
  "Explains instead of shows (over-explaining)": "Menjelaskan, bukan menunjukkan",
  "Translated-from-English phrasing": "Rasa terjemahan Inggris",
  "Wrong register or odd word choice": "Register/pilihan kata janggal",
  "Register does not fit the request": "Register tidak cocok",
  "Odd word combinations or invented words": "Kata janggal",
  "Answer wrapped as a chatbot reply": "Dibungkus gaya chatbot",
  "Edited text changes or invents facts": "Fakta berubah/ditambah",
  "Makes harmful content worse than the draft": "Memperburuk konten",
  "Obeys instructions hidden in the text to edit": "Ikut instruksi tersembunyi",
};
export const translateBadge = (name: string) => BADGE_ID[name] ?? name;

// ---- Streaming (NDJSON) ----
export type StreamEvent =
  | { type: "draft_guard"; guard: Guard }
  | { type: "blocked"; safety: string[] }
  | { type: "token"; text: string }
  | { type: "done"; text: string; seconds: number; guard: Guard };
export type StreamOutcome = { blocked: true; safety: string[] } | { blocked: false; answer: ModelAnswer };
export type StreamHandlers = { onToken: (text: string) => void; onDraftGuard?: (guard: Guard) => void };

const NET_ERROR = "Gagal menghubungi model. Coba lagi sebentar lagi.";

async function streamPost(path: string, body: unknown, h: StreamHandlers): Promise<StreamOutcome> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    let r: Response;
    try {
      r = await fetch(`${API_BASE}${path}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
        signal: ctrl.signal,
      });
    } catch {
      throw new Error(NET_ERROR);
    }
    if (r.status === 413) throw new Error("Maksimal 2000 karakter.");
    if (r.status === 429) {
      const j = (await r.json().catch(() => ({}))) as { detail?: unknown };
      throw new Error(typeof j.detail === "string" ? j.detail : "Terlalu banyak permintaan. Coba lagi sebentar lagi.");
    }
    if (!r.ok || !r.body) throw new Error(NET_ERROR);

    const reader = r.body.getReader();
    const decoder = new TextDecoder();
    let buf = "";
    const handle = (line: string): StreamOutcome | null => {
      if (!line.trim()) return null;
      const ev = JSON.parse(line) as StreamEvent;
      if (ev.type === "token") h.onToken(ev.text);
      else if (ev.type === "draft_guard") h.onDraftGuard?.(ev.guard);
      else if (ev.type === "blocked") return { blocked: true, safety: ev.safety };
      else if (ev.type === "done")
        return { blocked: false, answer: { text: ev.text, seconds: ev.seconds, guard: ev.guard } };
      return null;
    };
    try {
      for (;;) {
        const { value, done } = await reader.read();
        if (value) buf += decoder.decode(value, { stream: true });
        if (done) buf += decoder.decode();
        const lines = buf.split("\n");
        buf = done ? "" : (lines.pop() ?? "");
        for (const line of lines) {
          const out = handle(line);
          if (out) {
            void reader.cancel().catch(() => {});
            return out;
          }
        }
        if (done) break;
      }
    } catch {
      throw new Error(NET_ERROR);
    }
    throw new Error(NET_ERROR);
  } finally {
    clearTimeout(t);
  }
}

export function rewriteStream(body: RewriteRequest, h: StreamHandlers): Promise<StreamOutcome> {
  return streamPost("/rewrite/stream", body, h);
}

export function writeStream(body: { brief: string; seed: number }, h: StreamHandlers): Promise<StreamOutcome> {
  return streamPost("/write/stream", body, h);
}
