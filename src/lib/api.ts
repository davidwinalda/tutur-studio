import { supabase } from "@/integrations/supabase/client";
import type { BackendMessage } from "@/lib/i18n";

export type { BackendMessage } from "@/lib/i18n";

export const API_BASE = "https://davidwinalda94--tutur-studio-gate.us-east.modal.run";

export type Guard = { safety: string[]; style: string[]; checked: number } | { error: string };
export type ModelAnswer = { text: string; seconds: number; guard: Guard };
export type TuturLmRewriteResult =
  | { blocked: true; draft_guard: Guard }
  | { blocked: false; draft_guard: Guard; tuturlm: ModelAnswer };
export type BaseRewriteResult = { blocked: false; base: ModelAnswer };
export type WriteResult =
  | { blocked: true; draft_guard: Guard }
  | { blocked: false; draft: ModelAnswer };
export type Quota = { used: number; limit: number };
export type Me = {
  quota: { rapikan: Quota; tulis: Quota };
  open: boolean;
  reason: BackendMessage | null;
  gpu: "awake" | "asleep";
};
export type Health = {
  ok: boolean;
  open: boolean;
  reason: BackendMessage | null;
  gpu: "awake" | "asleep";
};
export type WarmResult = { gpu: "awake" | "waking" };

type RewriteRequest = {
  text: string;
  brief: string;
  seed: number;
  model: "tuturlm" | "base";
  mode: "rapikan" | "tulis";
};

const TIMEOUT_MS = 180_000;
const NET_ERROR: BackendMessage = {
  id: "Gagal menghubungi model. Coba lagi sebentar lagi.",
  en: "Could not reach the model. Please try again shortly.",
};
const MAX_TEXT_ERROR: BackendMessage = { id: "Maksimal 2000 karakter.", en: "Maximum 2,000 characters." };
const RATE_LIMIT_ERROR: BackendMessage = {
  id: "Terlalu banyak permintaan. Coba lagi sebentar lagi.",
  en: "Too many requests. Please try again shortly.",
};
export const SESSION_EXPIRED = "Sesi login habis. Masuk lagi dengan Google.";

export class ApiError extends Error {
  status: number;
  backendMessage: BackendMessage;

  constructor(message: BackendMessage, status: number) {
    super(typeof message === "string" ? message : message.en);
    this.name = "ApiError";
    this.status = status;
    this.backendMessage = message;
  }
}

async function fetchWithTimeout(url: string, init: RequestInit = {}) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    return await fetch(url, { ...init, signal: ctrl.signal });
  } finally {
    clearTimeout(t);
  }
}

async function accessToken() {
  const { data } = await supabase.auth.getSession();
  if (!data.session?.access_token) throw new ApiError(SESSION_EXPIRED, 401);
  return data.session.access_token;
}

async function authHeaders(json = false): Promise<Record<string, string>> {
  return {
    Authorization: `Bearer ${await accessToken()}`,
    ...(json ? { "Content-Type": "application/json" } : {}),
  };
}

async function responseError(response: Response): Promise<ApiError> {
  const body = (await response.json().catch(() => ({}))) as { detail?: unknown };
  const detail = typeof body.detail === "string" || (
    typeof body.detail === "object" && body.detail !== null &&
    typeof (body.detail as { id?: unknown }).id === "string" &&
    typeof (body.detail as { en?: unknown }).en === "string"
  ) ? body.detail as BackendMessage : null;
  if (response.status === 401) {
    await supabase.auth.signOut().catch(() => {});
    return new ApiError(SESSION_EXPIRED, 401);
  }
  if (response.status === 413) return new ApiError(MAX_TEXT_ERROR, 413);
  if (response.status === 429) {
    return new ApiError(detail ?? RATE_LIMIT_ERROR, 429);
  }
  if (response.status === 503) return new ApiError(detail ?? NET_ERROR, 503);
  return new ApiError(detail ?? NET_ERROR, response.status);
}

async function request<T>(path: string, init: RequestInit = {}, authenticated = true): Promise<T> {
  let response: Response;
  try {
    const headers = new Headers(init.headers);
    if (authenticated) {
      const auth = await authHeaders(init.method === "POST");
      Object.entries(auth).forEach(([key, value]) => headers.set(key, value));
    }
    response = await fetchWithTimeout(`${API_BASE}${path}`, { ...init, headers });
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError(NET_ERROR, 0);
  }
  if (!response.ok) throw await responseError(response);
  return (await response.json()) as T;
}

async function post<T>(path: string, body: unknown): Promise<T> {
  return request<T>(path, { method: "POST", body: JSON.stringify(body) });
}

export function getHealth(): Promise<Health> {
  return request<Health>("/health", {}, false);
}

export function getMe(): Promise<Me> {
  return request<Me>("/me");
}

export function warmModel(): Promise<WarmResult> {
  return post<WarmResult>("/warm", {});
}

// Kept for the original non-streaming integration; the page uses the streaming API below.
export function warmUp(): Promise<boolean> {
  return (async () => {
    for (let i = 0; i < 2; i++) {
      try {
        const health = await getHealth();
        if (health.ok) return true;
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
  | { type: "error"; message: BackendMessage }
  | { type: "done"; text: string; seconds: number; guard: Guard };
export type StreamOutcome = { blocked: true; safety: string[] } | { blocked: false; answer: ModelAnswer };
export type StreamHandlers = { onToken: (text: string) => void; onDraftGuard?: (guard: Guard) => void };

async function streamPost(path: string, body: unknown, h: StreamHandlers): Promise<StreamOutcome> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    let response: Response;
    try {
      response = await fetch(`${API_BASE}${path}`, {
        method: "POST",
        headers: await authHeaders(true),
        body: JSON.stringify(body),
        signal: ctrl.signal,
      });
    } catch (error) {
      if (error instanceof ApiError) throw error;
      throw new ApiError(NET_ERROR, 0);
    }
    if (!response.ok) throw await responseError(response);
    if (!response.body) throw new ApiError(NET_ERROR, 0);

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    const handle = (line: string): StreamOutcome | null => {
      if (!line.trim()) return null;
      const event = JSON.parse(line) as StreamEvent;
      if (event.type === "token") h.onToken(event.text);
      else if (event.type === "draft_guard") h.onDraftGuard?.(event.guard);
      else if (event.type === "blocked") return { blocked: true, safety: event.safety };
      else if (event.type === "error") throw new ApiError(event.message, 200);
      else if (event.type === "done") {
        return { blocked: false, answer: { text: event.text, seconds: event.seconds, guard: event.guard } };
      }
      return null;
    };
    try {
      for (;;) {
        const { value, done } = await reader.read();
        if (value) buffer += decoder.decode(value, { stream: true });
        if (done) buffer += decoder.decode();
        const lines = buffer.split("\n");
        buffer = done ? "" : (lines.pop() ?? "");
        for (const line of lines) {
          const outcome = handle(line);
          if (outcome) {
            void reader.cancel().catch(() => {});
            return outcome;
          }
        }
        if (done) break;
      }
    } catch (error) {
      if (error instanceof ApiError) throw error;
      throw new ApiError(NET_ERROR, 0);
    }
    throw new ApiError(NET_ERROR, 0);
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
