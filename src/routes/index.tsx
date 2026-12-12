import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { Check, ChevronDown, Copy, Loader2, Moon, Sun } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { rewrite, translateBadge, warmUp, type Guard, type ModelAnswer, type RewriteResult } from "@/lib/api";
import { EXAMPLES } from "@/lib/examples";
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
const MAX_TEXT = 2000;
const MAX_BRIEF = 500;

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

function ResultCard({ title, answer, highlight }: { title: string; answer: ModelAnswer | null; highlight?: boolean }) {
  const [copied, setCopied] = useState(false);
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
      {answer ? (
        <>
          <div className="whitespace-pre-wrap break-words font-serif text-[1.05rem] leading-relaxed">{answer.text}</div>
          <p className="mt-4 text-xs text-muted-foreground">{answer.seconds.toFixed(1)} detik</p>
          <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t pt-3">
            <span className="mr-1 text-xs text-muted-foreground">White Circle</span>
            <GuardBadges guard={answer.guard} />
          </div>
        </>
      ) : (
        <div className="space-y-2.5">
          {[100, 92, 96, 70, 88, 60].map((w, i) => (
            <Skeleton key={i} className="h-4" style={{ width: `${w}%` }} />
          ))}
        </div>
      )}
    </section>
  );
}

function Index() {
  const [status, setStatus] = useState<Status>("warming");
  const [brief, setBrief] = useState("");
  const [text, setText] = useState("");
  const [loading, setLoading] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [result, setResult] = useState<RewriteResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [dark, setDark] = useState(false);
  const started = useRef(false);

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
  useEffect(() => {
    if (!loading) return;
    setElapsed(0);
    const t0 = Date.now();
    const id = setInterval(() => setElapsed(Math.floor((Date.now() - t0) / 1000)), 1000);
    return () => clearInterval(id);
  }, [loading]);

  const submit = async (seed: number) => {
    setLoading(true);
    setError(null);
    setResult(null);
    try {
      setResult(await rewrite({ text, brief, seed }));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal menghubungi model. Coba lagi sebentar lagi.");
    } finally {
      setLoading(false);
    }
  };

  const canSubmit = status === "ready" && !loading && text.trim().length > 0;
  const ok = result && !result.blocked ? result : null;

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
          <div className="space-y-2">
            <Label htmlFor="brief">Kebutuhan (opsional)</Label>
            <Textarea
              id="brief"
              rows={2}
              maxLength={MAX_BRIEF}
              value={brief}
              onChange={(e) => setBrief(e.target.value.slice(0, MAX_BRIEF))}
              placeholder="Misal: caption Instagram untuk pembukaan cabang baru, nada santai."
            />
          </div>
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
          <div className="mt-4 flex flex-wrap gap-2">
            <span className="self-center text-xs text-muted-foreground">Contoh:</span>
            {EXAMPLES.map((ex) => (
              <button
                key={ex.label}
                type="button"
                onClick={() => {
                  setBrief(ex.brief.slice(0, MAX_BRIEF));
                  setText(ex.text.slice(0, MAX_TEXT));
                }}
                className="rounded-full border px-3 py-1 text-xs transition-colors hover:border-primary hover:text-primary"
              >
                {ex.label}
              </button>
            ))}
          </div>
          <div className="mt-6 flex flex-wrap items-center gap-3">
            <Button disabled={!canSubmit} onClick={() => void submit(7)}>
              {loading && <Loader2 className="animate-spin" />}
              Rapikan
            </Button>
            {result && !loading && (
              <Button variant="ghost" disabled={!canSubmit} onClick={() => void submit(1 + Math.floor(Math.random() * 1_000_000))}>
                Coba lagi (versi lain)
              </Button>
            )}
          </div>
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
            </ul>
          </CollapsibleContent>
        </Collapsible>

        {error && (
          <div role="alert" className="mt-8 rounded-xl border border-destructive/40 bg-destructive/10 p-4 text-sm text-destructive">{error}</div>
        )}

        {result?.blocked && (
          <div role="alert" className="mt-8 rounded-xl border border-destructive/40 bg-destructive/10 p-4 text-sm text-destructive">
            Draf ini ditahan oleh White Circle karena: {"error" in result.draft_guard ? "-" : result.draft_guard.safety.join(", ")}. Tutur Studio tidak merapikan konten berbahaya.
          </div>
        )}

        {(loading || ok) && (
          <div className="mt-8">
            {loading ? (
              <p className="mb-4 text-sm text-muted-foreground">
                Sedang menulis… biasanya 10–50 detik. <span className="tabular-nums">({elapsed} detik)</span>
              </p>
            ) : ok ? (
              <div className="mb-4 flex flex-wrap items-center gap-1.5">
                <span className="mr-1 text-sm text-muted-foreground">Draf asli menurut White Circle</span>
                <GuardBadges guard={ok.draft_guard} />
              </div>
            ) : null}
            <div className="flex flex-col-reverse gap-5 md:grid md:grid-cols-2">
              <ResultCard title="Qwen3.5-4B (base)" answer={ok?.base ?? null} />
              <ResultCard title="TuturLM" answer={ok?.tuturlm ?? null} highlight />
            </div>
            <p className="mt-5 max-w-3xl text-xs leading-relaxed text-muted-foreground">
              Hasil bisa berbeda tiap percobaan. Di TuturBench (276 soal, 3 seed), TuturLM menjaga semua fakta keras di sekitar 72% teks, jadi tetap cek ulang angka dan nama sebelum dipakai. Penilaian White Circle juga bisa berbeda antar percobaan.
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
      <Pill className="gap-1.5 bg-warning text-warning-foreground"><Loader2 className="size-3 animate-spin" />Membangunkan model…</Pill>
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
