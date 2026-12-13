import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { Check, ChevronDown, Copy, Loader2, Moon, Sun } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { rewriteStream, translateBadge, warmUp, writeStream, type Guard, type ModelAnswer, type StreamOutcome } from "@/lib/api";
import { EXAMPLES, WRITE_EXAMPLES } from "@/lib/examples";
import { LINKS } from "@/lib/links";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Tutur Studio" },
      { name: "description", content: "Bandingkan Qwen3.5-4B dan TuturLM saat merapikan teks Indonesia yang terasa seperti tulisan AI." },
      { property: "og:title", content: "Tutur Studio" },
      { property: "og:description", content: "Bandingkan Qwen3.5-4B dan TuturLM saat merapikan teks Indonesia yang terasa seperti tulisan AI." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

type Status = "warming" | "ready" | "down";
type Mode = "rewrite" | "write";
type CardState = { answer: ModelAnswer | null; loading: boolean; error: string | null; partial: string };

const MAX_TEXT = 2000;
const MAX_BRIEF = 500;
const IDLE_CARD: CardState = { answer: null, loading: false, error: null, partial: "" };
const LOADING_CARD: CardState = { answer: null, loading: true, error: null, partial: "" };
const doneCard = (answer: ModelAnswer): CardState => ({ answer, loading: false, error: null, partial: "" });
const errorCard = (e: unknown): CardState => ({ answer: null, loading: false, error: requestError(e), partial: "" });
const blockedAsGuard = (safety: string[]): Guard => ({ safety, style: [], checked: 0 });
const requestError = (e: unknown) =>
  e instanceof Error ? e.message : "Gagal menghubungi model. Coba lagi sebentar lagi.";

function GuardBadges({ guard }: { guard: Guard }) {
  if ("error" in guard)
    return <Pill className="bg-muted text-muted-foreground">White Circle tidak tersedia</Pill>;
  const names = Array.from(new Set(guard.style.map(translateBadge)));
  if (names.length === 0) return <Pill className="bg-success text-success-foreground">Tidak ada catatan gaya</Pill>;
  return (
    <>
      {names.map((n) => (
        <Pill key={n} className="bg-warning text-warning-foreground">{n}</Pill>
      ))}
    </>
  );
}

function Pill({ children, className }: { children: React.ReactNode; className: string }) {
  return <span className={cn("inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium", className)}>{children}</span>;
}

function ResultCard({ title, state, highlight }: { title: string; state: CardState; highlight?: boolean }) {
  const [copied, setCopied] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const { answer } = state;

  useEffect(() => {
    if (!state.loading) return;
    setElapsed(0);
    const t0 = Date.now();
    const id = setInterval(() => setElapsed(Math.floor((Date.now() - t0) / 1000)), 1000);
    return () => clearInterval(id);
  }, [state.loading]);

  return (
    <section
      className={cn(
        "flex min-w-0 flex-col rounded-xl border bg-card p-5 sm:p-6",
        highlight && "border-primary/60 ring-1 ring-primary/20",
      )}
    >
      <div className="mb-4 flex items-center justify-between gap-3">
        <h2 className={cn("text-sm font-semibold", highlight && "text-primary")}>{title}</h2>
        {answer && (
          <Button
            variant="ghost"
            size="sm"
            aria-label={`Salin jawaban ${title}`}
            onClick={() => {
              void navigator.clipboard.writeText(answer.text);
              setCopied(true);
              setTimeout(() => setCopied(false), 1500);
            }}
          >
            {copied ? <Check /> : <Copy />}
            {copied ? "Tersalin" : "Salin"}
          </Button>
        )}
      </div>
      {state.error ? (
        <div role="alert" className="rounded-lg border border-destructive/40 bg-destructive/10 p-4 text-sm text-destructive">
          {state.error}
        </div>
      ) : answer ? (
        <>
          <div className="whitespace-pre-wrap break-words font-serif text-[1.05rem] leading-relaxed">{answer.text}</div>
          <p className="mt-4 text-xs text-muted-foreground">{answer.seconds.toFixed(1)} detik</p>
          <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t pt-3">
            <span className="mr-1 text-xs text-muted-foreground">White Circle</span>
            <GuardBadges guard={answer.guard} />
          </div>
        </>
      ) : state.loading && state.partial ? (
        <>
          <div className="whitespace-pre-wrap break-words font-serif text-[1.05rem] leading-relaxed">
            {state.partial}
            <span aria-hidden className="ml-0.5 inline-block h-[1.1em] w-[2px] translate-y-[0.2em] animate-pulse bg-foreground" />
          </div>
          <p className="mt-4 text-xs tabular-nums text-muted-foreground">{elapsed} detik</p>
        </>
      ) : state.loading ? (
        <>
          <div className="space-y-2.5">
            {[100, 92, 96, 70, 88, 60].map((w, i) => (
              <Skeleton key={i} className="h-4" style={{ width: `${w}%` }} />
            ))}
          </div>
          <p className="mt-4 text-xs tabular-nums text-muted-foreground">{elapsed} detik</p>
        </>
      ) : (
        <p className="text-sm text-muted-foreground">Menunggu langkah sebelumnya.</p>
      )}
    </section>
  );
}

export function Index() {
  const [status, setStatus] = useState<Status>("warming");
  const [mode, setMode] = useState<Mode>("rewrite");
  const [brief, setBrief] = useState("");
  const [text, setText] = useState("");
  const [attempted, setAttempted] = useState(false);
  const [draftGuard, setDraftGuard] = useState<Guard | null>(null);
  const [blockedGuard, setBlockedGuard] = useState<Guard | null>(null);
  const [leftCard, setLeftCard] = useState<CardState>(IDLE_CARD);
  const [rightCard, setRightCard] = useState<CardState>(IDLE_CARD);
  const [dark, setDark] = useState(false);
  const started = useRef(false);
  const runId = useRef(0);

  const wake = () => {
    setStatus("warming");
    void warmUp().then((ok) => setStatus(ok ? "ready" : "down"));
  };
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    wake();
  }, []);
  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
  }, [dark]);

  const clearResults = () => {
    setAttempted(false);
    setDraftGuard(null);
    setBlockedGuard(null);
    setLeftCard(IDLE_CARD);
    setRightCard(IDLE_CARD);
  };

  const switchMode = (nextMode: Mode) => {
    if (nextMode === mode) return;
    runId.current += 1;
    setMode(nextMode);
    clearResults();
  };

  const submit = async (seed: number) => {
    const currentRun = ++runId.current;
    const currentMode = mode;
    const currentBrief = brief;
    const currentText = text;
    setAttempted(true);
    setDraftGuard(null);
    setBlockedGuard(null);

    const live = (set: (fn: (c: CardState) => CardState) => void) => (t: string) => {
      if (runId.current !== currentRun) return;
      set((c) => ({ ...c, partial: c.partial + t }));
    };
    const stopBlocked = (out: StreamOutcome & { blocked: true }) => {
      setBlockedGuard(blockedAsGuard(out.safety));
      setLeftCard(IDLE_CARD);
      setRightCard(IDLE_CARD);
    };

    if (currentMode === "rewrite") {
      setLeftCard(LOADING_CARD);
      setRightCard(LOADING_CARD);

      try {
        const out = await rewriteStream(
          { text: currentText, brief: currentBrief, seed, model: "tuturlm" },
          {
            onToken: live(setRightCard),
            onDraftGuard: (g) => {
              if (runId.current === currentRun) setDraftGuard(g);
            },
          },
        );
        if (runId.current !== currentRun) return;
        if (out.blocked) return stopBlocked(out);
        setRightCard(doneCard(out.answer));
      } catch (e) {
        if (runId.current !== currentRun) return;
        setRightCard(errorCard(e));
      }

      try {
        const out = await rewriteStream(
          { text: currentText, brief: currentBrief, seed, model: "base" },
          { onToken: live(setLeftCard) },
        );
        if (runId.current !== currentRun) return;
        if (out.blocked) return stopBlocked(out);
        setLeftCard(doneCard(out.answer));
      } catch (e) {
        if (runId.current !== currentRun) return;
        setLeftCard(errorCard(e));
      }
      return;
    }

    setLeftCard(LOADING_CARD);
    setRightCard(IDLE_CARD);
    let draft: ModelAnswer;

    try {
      const out = await writeStream({ brief: currentBrief, seed }, { onToken: live(setLeftCard) });
      if (runId.current !== currentRun) return;
      if (out.blocked) return stopBlocked(out);
      draft = out.answer;
      setLeftCard(doneCard(out.answer));
      setRightCard(LOADING_CARD);
    } catch (e) {
      if (runId.current !== currentRun) return;
      setLeftCard(errorCard(e));
      return;
    }

    try {
      const out = await rewriteStream(
        { text: draft.text, brief: currentBrief, seed, model: "tuturlm" },
        { onToken: live(setRightCard) },
      );
      if (runId.current !== currentRun) return;
      if (out.blocked) {
        setBlockedGuard(blockedAsGuard(out.safety));
        setRightCard(IDLE_CARD);
        return;
      }
      setRightCard(doneCard(out.answer));
    } catch (e) {
      if (runId.current !== currentRun) return;
      setRightCard(errorCard(e));
    }
  };

  const busy = leftCard.loading || rightCard.loading;
  const canSubmit =
    status === "ready" && !busy && (mode === "rewrite" ? text.trim().length > 0 : brief.trim().length > 0);
  const hasCards =
    leftCard.loading || rightCard.loading || leftCard.answer !== null || rightCard.answer !== null ||
    leftCard.error !== null || rightCard.error !== null;
  const examples: { label: string; brief: string; text?: string }[] = mode === "rewrite" ? EXAMPLES : WRITE_EXAMPLES;

  return (
    <div className="min-h-screen bg-background">
      <div className="mx-auto max-w-6xl px-4 py-8 sm:px-8 sm:py-12">
        <header className="flex flex-col-reverse gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <h1 className="text-3xl font-semibold tracking-tight">
              tutur<span className="text-primary">.</span> <span className="font-normal text-muted-foreground">Studio</span>
            </h1>
            <p className="mt-2 max-w-2xl text-muted-foreground">
              Tempel draf yang kerasa kayak tulisan AI. TuturLM merapikannya jadi bahasa Indonesia yang natural, tanpa mengubah fakta.
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-2 self-end sm:self-auto">
            <StatusPill status={status} onRetry={wake} />
            <Button variant="ghost" size="icon" aria-label="Ganti tema" onClick={() => setDark((d) => !d)}>
              {dark ? <Sun /> : <Moon />}
            </Button>
          </div>
        </header>

        <section className="mt-8 rounded-xl border bg-card p-5 sm:p-6">
          <Tabs value={mode} onValueChange={(value) => switchMode(value as Mode)}>
            <TabsList className="grid w-full grid-cols-2">
              <TabsTrigger value="rewrite">Rapikan draf</TabsTrigger>
              <TabsTrigger value="write">Tulis dari nol</TabsTrigger>
            </TabsList>
          </Tabs>
          <p className="mt-4 text-sm text-muted-foreground">
            {mode === "rewrite"
              ? "Punya draf dari ChatGPT, Claude, atau model lain? Tempel di sini."
              : "Belum punya draf? Qwen3.5-4B (base) menulis draf pertama dari kebutuhanmu, lalu TuturLM merapikannya."}
          </p>

          <div className="mt-5 space-y-2">
            <Label htmlFor="brief">{mode === "rewrite" ? "Kebutuhan (opsional)" : "Kebutuhan"}</Label>
            <Textarea
              id="brief"
              rows={mode === "rewrite" ? 2 : 4}
              maxLength={MAX_BRIEF}
              required={mode === "write"}
              value={brief}
              onChange={(e) => setBrief(e.target.value.slice(0, MAX_BRIEF))}
              placeholder="Misal: caption Instagram untuk pembukaan cabang baru, nada santai."
            />
          </div>

          {mode === "rewrite" && (
            <div className="mt-5 space-y-2">
              <div className="flex items-baseline justify-between">
                <Label htmlFor="text">Teks yang mau dirapikan</Label>
                <span className="text-xs tabular-nums text-muted-foreground">{text.length} / {MAX_TEXT}</span>
              </div>
              <Textarea
                id="text"
                rows={8}
                maxLength={MAX_TEXT}
                value={text}
                onChange={(e) => setText(e.target.value.slice(0, MAX_TEXT))}
              />
            </div>
          )}

          <div className="mt-4 flex flex-wrap gap-2">
            <span className="self-center text-xs text-muted-foreground">Contoh:</span>
            {examples.map((ex) => (
              <button
                key={ex.label}
                type="button"
                onClick={() => {
                  setBrief(ex.brief.slice(0, MAX_BRIEF));
                  if (ex.text !== undefined) setText(ex.text.slice(0, MAX_TEXT));
                }}
                className="rounded-full border px-3 py-1 text-xs transition-colors hover:border-primary hover:text-primary"
              >
                {ex.label}
              </button>
            ))}
          </div>

          <div className="mt-6 flex flex-wrap items-center gap-3">
            <Button disabled={!canSubmit} onClick={() => void submit(7)}>
              {busy && <Loader2 className="animate-spin" />}
              {mode === "rewrite" ? "Rapikan" : "Tulis & rapikan"}
            </Button>
            {attempted && !busy && (
              <Button variant="ghost" disabled={!canSubmit} onClick={() => void submit(1 + Math.floor(Math.random() * 1_000_000))}>
                Coba lagi (versi lain)
              </Button>
            )}
          </div>

          <p className="mt-4 text-xs text-muted-foreground">
            Teks yang kamu kirim dan jawaban model disimpan untuk memperbaiki TuturLM. Jangan masukkan data pribadi.
          </p>
        </section>

        <Collapsible className="mt-4">
          <CollapsibleTrigger className="group flex items-center gap-1 text-sm font-medium text-muted-foreground hover:text-foreground">
            Cara kerja
            <ChevronDown className="size-4 transition-transform group-data-[state=open]:rotate-180" />
          </CollapsibleTrigger>
          <CollapsibleContent>
            <ul className="mt-3 space-y-2 text-sm text-muted-foreground">
              <li>TuturLM = Qwen3.5-4B + LoRA, dilatih dengan Halo di GPU Modal pada 2.364 pasangan: draf kaku buatan AI dan versi yang ditulis seperti orang Indonesia.</li>
              <li>Kedua model mendapat instruksi yang sama: rapikan teks supaya natural, pertahankan semua fakta.</li>
              <li>White Circle memeriksa draf dan setiap jawaban: kebijakan keamanan (draf berbahaya ditahan) dan kebijakan gaya untuk ciri tulisan AI.</li>
              <li>Mode Tulis dari nol: Qwen3.5-4B (base) menulis draf, TuturLM merapikannya. TuturLM sendiri tidak dilatih untuk menulis dari nol.</li>
            </ul>
          </CollapsibleContent>
        </Collapsible>

        {blockedGuard && (
          <div role="alert" className="mt-8 rounded-xl border border-destructive/40 bg-destructive/10 p-4 text-sm text-destructive">
            Draf ini ditahan oleh White Circle karena: {"error" in blockedGuard ? "-" : blockedGuard.safety.join(", ")}. Tutur Studio tidak merapikan konten berbahaya.
          </div>
        )}

        {hasCards && (
          <div className="mt-8">
            {busy && (
              <p className="mb-4 text-sm text-muted-foreground">
                {mode === "write"
                  ? "Qwen menulis satu draf (±10 detik), lalu TuturLM merapikannya."
                  : "TuturLM mulai menulis dalam 1–2 detik."}
              </p>
            )}
            {mode === "rewrite" && draftGuard && (
              <div className="mb-4 flex flex-wrap items-center gap-1.5">
                <span className="mr-1 text-sm text-muted-foreground">Draf asli menurut White Circle</span>
                <GuardBadges guard={draftGuard} />
              </div>
            )}
            <div className={cn("flex gap-5 md:grid md:grid-cols-2", mode === "rewrite" ? "flex-col-reverse" : "flex-col")}>
              <ResultCard
                title={mode === "rewrite" ? "Qwen3.5-4B (base)" : "Draf dari Qwen3.5-4B (base)"}
                state={leftCard}
              />
              <ResultCard
                title={mode === "rewrite" ? "TuturLM" : "TuturLM (hasil rapian)"}
                state={rightCard}
                highlight
              />
            </div>
            {mode === "write" && (
              <p className="mt-5 max-w-3xl text-xs leading-relaxed text-muted-foreground">
                TuturLM tidak menulis dari nol: ia dilatih hanya untuk merapikan draf. Di mode ini, draf ditulis oleh model base yang sama, lalu dirapikan TuturLM.
              </p>
            )}
            <p className="mt-5 max-w-3xl text-xs leading-relaxed text-muted-foreground">
              Hasil bisa berbeda tiap percobaan. Di TuturBench (276 soal, 3 seed), TuturLM menjaga semua fakta keras di sekitar 72% teks, jadi tetap cek ulang angka dan nama sebelum dipakai. Penilaian White Circle juga bisa berbeda antar percobaan. Di Studio ini kedua model memakai temperature 0.3 supaya salah kata lebih jarang; ujian TuturBench memakai 0.7.
            </p>
          </div>
        )}

        <footer className="mt-16 border-t pt-6 text-xs text-muted-foreground">
          <div className="flex flex-wrap gap-4">
            {(Object.keys(LINKS) as (keyof typeof LINKS)[]).map((k) => {
              const url = LINKS[k];
              return url ? (
                <a key={k} href={url} target="_blank" rel="noreferrer" className="underline-offset-4 hover:text-foreground hover:underline">{k}</a>
              ) : (
                <span key={k}>{k}</span>
              );
            })}
          </div>
          <p className="mt-3">Dilatih dengan Halo · Model di Modal · Pengecekan oleh White Circle · Dibuat untuk White Circle Halo Competition.</p>
        </footer>
      </div>
    </div>
  );
}

function StatusPill({ status, onRetry }: { status: Status; onRetry: () => void }) {
  if (status === "warming")
    return (
      <Pill className="gap-1.5 bg-warning text-warning-foreground"><Loader2 className="size-3 animate-spin" />Membangunkan model… (±2 menit, hanya pertama kali)</Pill>
    );
  if (status === "ready")
    return <Pill className="gap-1.5 bg-success text-success-foreground"><span className="size-1.5 rounded-full bg-current" />Siap</Pill>;
  return (
    <Pill className="gap-2 bg-destructive/10 text-destructive">
      Model tidak bisa dihubungi
      <button type="button" onClick={onRetry} className="underline underline-offset-2">Coba lagi</button>
    </Pill>
  );
}
