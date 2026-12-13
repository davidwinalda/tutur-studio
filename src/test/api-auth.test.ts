import { beforeEach, describe, expect, it, vi } from "vitest";

import { supabase } from "@/integrations/supabase/client";
import {
  API_BASE,
  SESSION_EXPIRED,
  getHealth,
  getMe,
  rewriteStream,
  writeStream,
} from "@/lib/api";

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    auth: {
      getSession: vi.fn(),
      signOut: vi.fn(),
    },
  },
}));

const guard = { safety: [], style: [], checked: 1 };
const doneLine = `${JSON.stringify({ type: "done", text: "Hasil.", seconds: 1, guard })}\n`;

describe("model gateway authentication", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(supabase.auth.getSession).mockResolvedValue({
      data: { session: { access_token: "secret-test-token" } as never },
      error: null,
    });
    vi.mocked(supabase.auth.signOut).mockResolvedValue({ error: null });
  });

  it("sends the bearer token and mode on rewrite streams", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(doneLine, { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    await rewriteStream(
      { text: "Draf.", brief: "Santai.", seed: 7, model: "tuturlm", mode: "rapikan" },
      { onToken: vi.fn() },
    );

    expect(fetchMock).toHaveBeenCalledWith(`${API_BASE}/rewrite/stream`, expect.objectContaining({
      method: "POST",
      headers: {
        Authorization: "Bearer secret-test-token",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ text: "Draf.", brief: "Santai.", seed: 7, model: "tuturlm", mode: "rapikan" }),
    }));
  });

  it("sends the bearer token on write streams but not health checks", async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(doneLine, { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ ok: true, open: true, reason: null, gpu: "awake" }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    await writeStream({ brief: "Caption kopi", seed: 7 }, { onToken: vi.fn() });
    await getHealth();

    expect(fetchMock.mock.calls[0]?.[1]?.headers).toEqual({
      Authorization: "Bearer secret-test-token",
      "Content-Type": "application/json",
    });
    expect(fetchMock.mock.calls[0]?.[1]?.body).toBe(JSON.stringify({ brief: "Caption kopi", seed: 7 }));
    expect(fetchMock.mock.calls[1]?.[1]?.headers).toEqual(new Headers());
  });

  it("signs out and returns the session message on a 401", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("{}", { status: 401 })));

    await expect(getMe()).rejects.toThrow(SESSION_EXPIRED);
    expect(supabase.auth.signOut).toHaveBeenCalledTimes(1);
  });

  it("surfaces the new stream error event message", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response('{"type":"error","message":"Kuota habis."}\n', { status: 200 })));

    await expect(writeStream({ brief: "Caption kopi", seed: 7 }, { onToken: vi.fn() })).rejects.toThrow("Kuota habis.");
  });

  it("preserves both language fields from backend error details", async () => {
    const detail = { id: "Kuota harian habis.", en: "Daily limit reached." };
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ detail }), { status: 429 })));

    const error = await getMe().catch((value: unknown) => value);
    expect(error).toMatchObject({ status: 429, backendMessage: detail });
  });

  it("preserves both language fields from stream error events", async () => {
    const message = { id: "Model sibuk.", en: "The model is busy." };
    const line = `${JSON.stringify({ type: "error", message })}\n`;
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(line, { status: 200 })));

    const error = await writeStream({ brief: "Caption kopi", seed: 7 }, { onToken: vi.fn() }).catch((value: unknown) => value);
    expect(error).toMatchObject({ backendMessage: message });
  });
});
