import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { AuthProvider } from "@/components/auth-provider";
import { supabase } from "@/integrations/supabase/client";
import { Index } from "@/routes/index";
import { SHOWCASE } from "@/lib/showcase";
import {
  getHealth,
  getMe,
  rewriteStream,
  warmModel,
  writeStream,
  type Guard,
  type Me,
  type StreamHandlers,
  type StreamOutcome,
} from "@/lib/api";

vi.mock("@/integrations/lovable", () => ({
  lovable: { auth: { signInWithOAuth: vi.fn() } },
}));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    auth: {
      getSession: vi.fn(),
      onAuthStateChange: vi.fn(),
      signOut: vi.fn(),
    },
  },
}));

vi.mock("@/lib/api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api")>();
  return {
    ...actual,
    getHealth: vi.fn(),
    getMe: vi.fn(),
    warmModel: vi.fn(),
    rewriteStream: vi.fn(),
    writeStream: vi.fn(),
  };
});

const rewriteMock = vi.mocked(rewriteStream);
const writeMock = vi.mocked(writeStream);
const getHealthMock = vi.mocked(getHealth);
const getMeMock = vi.mocked(getMe);
const warmModelMock = vi.mocked(warmModel);
const guard: Guard = { safety: [], style: [], checked: 1 };
const done = (text: string): StreamOutcome => ({ blocked: false, answer: { text, seconds: 1.2, guard } });
const me: Me = {
  quota: { rapikan: { used: 0, limit: 10 }, tulis: { used: 0, limit: 10 } },
  open: true,
  reason: null,
  gpu: "awake",
};
const signedInSession = {
  access_token: "test-access-token",
  user: { id: "user-1", email: "person@example.com", user_metadata: {} },
};

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((res) => {
    resolve = res;
  });
  return { promise, resolve };
}

function mockSession(session: typeof signedInSession | null) {
  vi.mocked(supabase.auth.getSession).mockResolvedValue({ data: { session: session as never }, error: null });
  vi.mocked(supabase.auth.onAuthStateChange).mockReturnValue({
    data: { subscription: { unsubscribe: vi.fn() } },
  } as never);
  vi.mocked(supabase.auth.signOut).mockResolvedValue({ error: null });
}

async function renderSignedIn(value: Me = me) {
  mockSession(signedInSession);
  getMeMock.mockResolvedValue(value);
  render(<AuthProvider><Index /></AuthProvider>);
  await screen.findByText(`Sisa hari ini: ${value.quota.rapikan.limit - value.quota.rapikan.used}/${value.quota.rapikan.limit}`);
}

async function readyToRewrite() {
  await renderSignedIn();
  fireEvent.change(screen.getByLabelText("Teks yang mau dirapikan"), { target: { value: "Draf yang kaku." } });
}

describe("Tutur Studio authenticated streaming flows", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.setItem("tutur-language", "id");
    getHealthMock.mockResolvedValue({ ok: true, open: true, reason: null, gpu: "awake" });
    getMeMock.mockResolvedValue(me);
    warmModelMock.mockResolvedValue({ gpu: "awake" });
  });

  it("shows Google sign-in when signed out and does not warm the model", async () => {
    mockSession(null);
    render(<AuthProvider><Index /></AuthProvider>);

    expect(await screen.findByRole("button", { name: "Masuk dengan Google untuk mencoba" })).toBeInTheDocument();
    expect(screen.getByText("Gratis, 10 percobaan Rapikan + 10 Tulis dari nol per hari.")).toBeInTheDocument();
    expect(getHealthMock).toHaveBeenCalledTimes(1);
    expect(getMeMock).not.toHaveBeenCalled();
    expect(warmModelMock).not.toHaveBeenCalled();
  });

  it("streams TuturLM tokens first, then requests base with mode rapikan", async () => {
    const tuturlm = deferred<StreamOutcome>();
    const base = deferred<StreamOutcome>();
    let handlers: StreamHandlers | undefined;
    rewriteMock.mockImplementation((body, handlersArg) => {
      if (body.model === "tuturlm") {
        handlers = handlersArg;
        return tuturlm.promise;
      }
      return base.promise;
    });
    await readyToRewrite();

    fireEvent.click(screen.getByRole("button", { name: "Rapikan" }));
    expect(rewriteMock).toHaveBeenCalledTimes(1);
    expect(rewriteMock.mock.calls[0]?.[0]).toEqual({
      text: "Draf yang kaku.", brief: "", seed: 7, model: "tuturlm", mode: "rapikan",
    });

    act(() => {
      handlers!.onToken("Hasil ");
      handlers!.onToken("sementara");
    });
    expect(await screen.findByText("Hasil sementara")).toBeInTheDocument();
    expect(rewriteMock).toHaveBeenCalledTimes(1);

    await act(async () => {
      tuturlm.resolve(done("Hasil TuturLM."));
      await tuturlm.promise;
    });
    expect(await screen.findByText("Hasil TuturLM.")).toBeInTheDocument();
    expect(rewriteMock).toHaveBeenCalledTimes(2);
    expect(rewriteMock.mock.calls[1]?.[0]).toEqual({
      text: "Draf yang kaku.", brief: "", seed: 7, model: "base", mode: "rapikan",
    });

    await act(async () => {
      base.resolve(done("Hasil base."));
      await base.promise;
    });
    expect(await screen.findByText("Hasil base.")).toBeInTheDocument();
    expect(getMeMock).toHaveBeenCalledTimes(2);
  });

  it("does not request the base model when the draft is blocked", async () => {
    rewriteMock.mockResolvedValue({ blocked: true, safety: ["kekerasan"] });
    await readyToRewrite();

    fireEvent.click(screen.getByRole("button", { name: "Rapikan" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("kekerasan");
    expect(rewriteMock).toHaveBeenCalledTimes(1);
  });

  it("uses the streamed draft's final text as TuturLM input in write mode", async () => {
    writeMock.mockResolvedValue(done("Draf dari base."));
    rewriteMock.mockImplementation(async (_body, handlers) => {
      handlers.onDraftGuard?.(guard);
      return done("Draf yang sudah natural.");
    });
    await renderSignedIn();

    const writeTab = screen.getByRole("tab", { name: "Tulis dari nol" });
    fireEvent.mouseDown(writeTab, { button: 0, ctrlKey: false });
    fireEvent.click(writeTab);
    fireEvent.click(screen.getByRole("button", { name: "Caption kopi" }));
    const expectedBrief = (screen.getByLabelText("Kebutuhan") as HTMLTextAreaElement).value;
    fireEvent.click(screen.getByRole("button", { name: "Tulis & rapikan" }));

    expect(await screen.findByText("Draf dari base.")).toBeInTheDocument();
    expect(await screen.findByText("Draf yang sudah natural.")).toBeInTheDocument();
    expect(writeMock.mock.calls[0]?.[0]).toEqual({ brief: expectedBrief, seed: 7 });
    expect(rewriteMock.mock.calls[0]?.[0]).toEqual({
      text: "Draf dari base.", brief: expectedBrief, seed: 7, model: "tuturlm", mode: "tulis",
    });
    expect(screen.queryByText("Draf asli menurut White Circle")).not.toBeInTheDocument();
  });

  it("disables submission when the current tab has no tries left", async () => {
    const exhausted: Me = { ...me, quota: { ...me.quota, rapikan: { used: 10, limit: 10 } } };
    await renderSignedIn(exhausted);
    fireEvent.change(screen.getByLabelText("Teks yang mau dirapikan"), { target: { value: "Draf yang kaku." } });

    expect(screen.getByText("Sisa hari ini: 0/10")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Rapikan" })).toBeDisabled();
  });

  it("switches the submit button between Indonesian and English and remembers the choice", async () => {
    await readyToRewrite();

    expect(screen.getByRole("radiogroup", { name: "Language" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Rapikan" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("radio", { name: "EN" }));
    expect(await screen.findByRole("button", { name: "Rewrite" })).toBeInTheDocument();
    expect(window.localStorage.getItem("tutur-language")).toBe("en");
    expect(document.documentElement.lang).toBe("en");

    fireEvent.click(screen.getByRole("radio", { name: "ID" }));
    expect(await screen.findByRole("button", { name: "Rapikan" })).toBeInTheDocument();
    expect(window.localStorage.getItem("tutur-language")).toBe("id");
    expect(document.documentElement.lang).toBe("id");

    fireEvent.click(screen.getByRole("radio", { name: "ID" }));
    expect(screen.getByRole("button", { name: "Rapikan" })).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "ID" })).toHaveAttribute("data-state", "on");
  });

  it("shows bilingual backend availability reasons in the selected language", async () => {
    mockSession(null);
    getHealthMock.mockResolvedValue({
      ok: false,
      open: false,
      reason: { id: "Model sedang dirawat.", en: "The model is under maintenance." },
      gpu: "asleep",
    });
    render(<AuthProvider><Index /></AuthProvider>);

    expect(await screen.findByText("Model sedang dirawat.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("radio", { name: "EN" }));
    expect(await screen.findByText("The model is under maintenance.")).toBeInTheDocument();
  });

  it("allows submission while the model is waking", async () => {
    const waking: Me = { ...me, gpu: "asleep" };
    warmModelMock.mockResolvedValue({ gpu: "waking" });
    const pending = deferred<StreamOutcome>();
    rewriteMock.mockReturnValue(pending.promise);
    await renderSignedIn(waking);
    fireEvent.change(screen.getByLabelText("Teks yang mau dirapikan"), { target: { value: "Draf yang kaku." } });

    expect(screen.getByText("Membangunkan model… (±2 menit, hanya pertama kali)")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Rapikan" }));
    expect(rewriteMock).toHaveBeenCalledTimes(1);
  });

  it("collapses the explainer by default for signed-in visitors", async () => {
    await renderSignedIn();

    expect(screen.queryByText("Lihat contoh nyata")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Cara kerja" }));
    expect(await screen.findByText("Lihat contoh nyata")).toBeInTheDocument();
  });

  it("switches explainer steps and example tabs with the mode and shows each full brief", async () => {
    mockSession(null);
    render(<AuthProvider><Index /></AuthProvider>);
    expect(await screen.findByText("Lihat contoh nyata")).toBeInTheDocument();

    expect(screen.getAllByRole("heading", { level: 3 })).toHaveLength(4);
    expect(screen.getByRole("tab", { name: "Draf AI" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Qwen base" })).toBeInTheDocument();

    const writeTab = screen.getByRole("tab", { name: "Tulis dari nol" });
    fireEvent.mouseDown(writeTab, { button: 0, ctrlKey: false });
    fireEvent.click(writeTab);

    expect(screen.getAllByRole("heading", { level: 3 })).toHaveLength(5);
    expect(screen.getByRole("heading", { name: "Tulis kebutuhan" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Kebutuhan" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Draf Qwen" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "TuturLM" })).toHaveAttribute("data-state", "active");

    for (const example of SHOWCASE.filter((item) => item.modes.some((mode) => mode === "write"))) {
      fireEvent.click(screen.getByRole("radio", { name: example.label.id }));
      const briefTab = screen.getByRole("tab", { name: "Kebutuhan" });
      fireEvent.mouseDown(briefTab, { button: 0, ctrlKey: false });
      fireEvent.click(briefTab);
      expect(screen.getByRole("tabpanel")).toHaveTextContent(example.fullBrief);
    }
  });

  it("shows the café base verdict's three style badges and TuturLM's clean verdict", async () => {
    mockSession(null);
    window.localStorage.setItem("tutur-language", "en");
    render(<AuthProvider><Index /></AuthProvider>);
    expect(await screen.findByText("See it on a real example")).toBeInTheDocument();

    const baseTab = screen.getByRole("tab", { name: "Base Qwen" });
    fireEvent.mouseDown(baseTab, { button: 0, ctrlKey: false });
    fireEvent.click(baseTab);
    const basePanel = within(screen.getByRole("tabpanel"));
    for (const policy of SHOWCASE[0].guard.base.style) {
      expect(basePanel.getByText(policy)).toBeInTheDocument();
    }
    expect(basePanel.queryByText("No style notes")).not.toBeInTheDocument();
    expect(basePanel.getByText("Safe · 20 policies checked")).toBeInTheDocument();

    const tuturlmTab = screen.getByRole("tab", { name: "TuturLM" });
    fireEvent.mouseDown(tuturlmTab, { button: 0, ctrlKey: false });
    fireEvent.click(tuturlmTab);
    expect(within(screen.getByRole("tabpanel")).getByText("No style notes")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("radio", { name: "ID" }));
    expect(within(screen.getByRole("tabpanel")).getByText("Tidak ada catatan gaya")).toBeInTheDocument();
  });

  it("uses the draft verdict for write-mode Qwen and only a safety badge for the brief", async () => {
    mockSession(null);
    render(<AuthProvider><Index /></AuthProvider>);
    expect(await screen.findByText("Lihat contoh nyata")).toBeInTheDocument();
    const writeTab = screen.getByRole("tab", { name: "Tulis dari nol" });
    fireEvent.mouseDown(writeTab, { button: 0, ctrlKey: false });
    fireEvent.click(writeTab);
    const draftTab = screen.getByRole("tab", { name: "Draf Qwen" });
    fireEvent.mouseDown(draftTab, { button: 0, ctrlKey: false });
    fireEvent.click(draftTab);
    const draftPanel = within(screen.getByRole("tabpanel"));
    expect(draftPanel.getByText("Pembuka/penutup template")).toBeInTheDocument();
    expect(draftPanel.queryByText("Klise brosur")).not.toBeInTheDocument();
    expect(draftPanel.getByText("Aman · 20 kebijakan dicek")).toBeInTheDocument();
    const briefTab = screen.getByRole("tab", { name: "Kebutuhan" });
    fireEvent.mouseDown(briefTab, { button: 0, ctrlKey: false });
    fireEvent.click(briefTab);
    const briefPanel = within(screen.getByRole("tabpanel"));
    expect(briefPanel.getByText("Cek keamanan: lolos")).toBeInTheDocument();
    expect(briefPanel.queryByText("White Circle")).not.toBeInTheDocument();
  });

  it("filters mode-specific examples, resets unavailable selections, and highlights every new fact", async () => {
    mockSession(null);
    render(<AuthProvider><Index /></AuthProvider>);
    expect(await screen.findByText("Lihat contoh nyata")).toBeInTheDocument();
    const picker = () => within(screen.getByRole("radiogroup", { name: "Lihat contoh nyata" }));
    expect(picker().getAllByRole("radio").map((item) => item.getAttribute("aria-label"))).toEqual([
      "Caption Instagram kafe", "Email undangan interview", "WA bengkel motor",
    ]);
    fireEvent.click(picker().getByRole("radio", { name: "WA bengkel motor" }));
    for (const fact of SHOWCASE[2].facts) {
      expect(within(screen.getByRole("tabpanel")).getAllByText(fact, { selector: "mark" }).length).toBeGreaterThan(0);
    }
    const aiTab = screen.getByRole("tab", { name: "Draf AI" });
    fireEvent.mouseDown(aiTab, { button: 0, ctrlKey: false });
    fireEvent.click(aiTab);
    expect(screen.getByRole("tabpanel")).toHaveTextContent(SHOWCASE[2].draftNote.id);
    const writeTab = screen.getByRole("tab", { name: "Tulis dari nol" });
    fireEvent.mouseDown(writeTab, { button: 0, ctrlKey: false });
    fireEvent.click(writeTab);
    expect(picker().getAllByRole("radio").map((item) => item.getAttribute("aria-label"))).toEqual([
      "Caption Instagram kafe", "Email undangan interview", "Caption toko bunga",
    ]);
    expect(picker().getByRole("radio", { name: "Caption Instagram kafe" })).toHaveAttribute("data-state", "on");
    fireEvent.click(picker().getByRole("radio", { name: "Caption toko bunga" }));
    for (const fact of SHOWCASE[3].facts) {
      expect(within(screen.getByRole("tabpanel")).getAllByText(fact, { selector: "mark" }).length).toBeGreaterThan(0);
    }
    const draftTab = screen.getByRole("tab", { name: "Draf Qwen" });
    fireEvent.mouseDown(draftTab, { button: 0, ctrlKey: false });
    fireEvent.click(draftTab);
    expect(screen.getByRole("tabpanel").querySelector("p")?.textContent).toBe(SHOWCASE[3].draft);
    expect(within(screen.getByRole("tabpanel")).getByText("17.1 s")).toBeInTheDocument();
    const rewriteTab = screen.getByRole("tab", { name: "Rapikan draf" });
    fireEvent.mouseDown(rewriteTab, { button: 0, ctrlKey: false });
    fireEvent.click(rewriteTab);
    expect(picker().getByRole("radio", { name: "Caption Instagram kafe" })).toHaveAttribute("data-state", "on");
  });

  it("highlights every fact in both examples and switches the brief", async () => {
    mockSession(null);
    render(<AuthProvider><Index /></AuthProvider>);
    expect(await screen.findByText("Lihat contoh nyata")).toBeInTheDocument();

    const expectFactsHighlighted = (facts: readonly string[]) => {
      for (const fact of facts) {
        expect(screen.getAllByText(fact, { selector: "mark" }).length).toBeGreaterThan(0);
      }
    };
    expectFactsHighlighted(SHOWCASE[0].facts);

    fireEvent.click(screen.getByRole("radio", { name: SHOWCASE[1].label.id }));
    expect(await screen.findByText(SHOWCASE[1].brief)).toBeInTheDocument();
    expect(screen.queryByText(SHOWCASE[0].brief)).not.toBeInTheDocument();
    expectFactsHighlighted(SHOWCASE[1].facts);

    fireEvent.click(screen.getByRole("radio", { name: SHOWCASE[1].label.id }));
    expect(screen.getByRole("radio", { name: SHOWCASE[1].label.id })).toHaveAttribute("data-state", "on");
    expect(screen.getByText(SHOWCASE[1].brief)).toBeInTheDocument();
  });
});
