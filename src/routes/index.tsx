import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { Bot, Check, CircleAlert, CircleCheck, Clock, Copy, Gift, Loader2, Lock, Moon, PenLine, ShieldCheck, Sparkles, Sun, Wand2 } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { useAuth } from "@/components/auth-provider";
import { GuardBadges } from "@/components/guard-badges";
import { DraftIllustration } from "@/components/draft-illustration";
import { HowItWorks } from "@/components/how-it-works";
import { lovable } from "@/integrations/lovable";
import {
  ApiError,
  SESSION_EXPIRED,
  getHealth,
  getMe,
  rewriteStream,
  warmModel,
  writeStream,
  type BackendMessage,
  type Guard,
  type Me,
  type ModelAnswer,
  type StreamOutcome,
} from "@/lib/api";
import { EXAMPLES, WRITE_EXAMPLES } from "@/lib/examples";
import { COPY, localizeMessage, type InterfaceCopy, type Language } from "@/lib/i18n";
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

type Status = "idle" | "warming" | "ready" | "down";
type Mode = "rewrite" | "write";
type CardState = { answer: ModelAnswer | null; loading: boolean; error: BackendMessage | null; partial: string };
type Availability = Pick<Me, "open" | "reason" | "gpu">;

const MAX_TEXT = 2000;
const MAX_BRIEF = 500;
const IDLE_CARD: CardState = { answer: null, loading: false, error: null, partial: "" };
const LOADING_CARD: CardState = { answer: null, loading: true, error: null, partial: "" };
const doneCard = (answer: ModelAnswer): CardState => ({ answer, loading: false, error: null, partial: "" });
const errorCard = (e: unknown): CardState => ({ answer: null, loading: false, error: requestError(e), partial: "" });
const blockedAsGuard = (safety: string[]): Guard => ({ safety, style: [], checked: 0 });
const requestError = (e: unknown): BackendMessage => {
  if (e instanceof ApiError && e.status === 401) {
    return { id: SESSION_EXPIRED, en: COPY.en.sessionExpired };
  }
  if (e instanceof ApiError) return e.backendMessage;
  return e instanceof Error ? e.message : { id: COPY.id.networkError, en: COPY.en.networkError };
};


function ResultCard({ title, state, highlight, language, t }: {
  title: string;
  state: CardState;
  highlight?: boolean;
  language: Language;
  t: InterfaceCopy;
}) {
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
        <h2 className={cn("flex items-center gap-1.5 text-sm font-semibold", highlight && "text-primary")}>{highlight ? <Sparkles aria-hidden="true" className="size-4 shrink-0" /> : <Bot aria-hidden="true" className="size-4 shrink-0" />}{title}</h2>
        {answer && (
          <Button
            variant="ghost"
            size="sm"
            aria-label={`${t.copyAnswer} ${title}`}
            onClick={() => {
              void navigator.clipboard.writeText(answer.text);
              setCopied(true);
              setTimeout(() => setCopied(false), 1500);
            }}
          >
            {copied ? <Check /> : <Copy />}
            {copied ? t.copied : t.copy}
          </Button>
        )}
      </div>
      {state.error ? (
        <Alert variant="destructive" className="border-destructive/40 bg-destructive/10">
          <AlertDescription>{localizeMessage(state.error, language)}</AlertDescription>
        </Alert>
      ) : answer ? (
        <>
          <div className="whitespace-pre-wrap break-words font-serif text-[1.05rem] leading-relaxed">{answer.text}</div>
          <p className="mt-4 flex items-center gap-1.5 text-xs text-muted-foreground"><Clock aria-hidden="true" className="size-3.5 shrink-0" />{answer.seconds.toFixed(1)} {t.seconds}</p>
          <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t pt-3">
            <span className="mr-1 inline-flex items-center gap-1 text-xs text-muted-foreground"><ShieldCheck aria-hidden="true" className="size-4 shrink-0" />White Circle</span>
            <GuardBadges guard={answer.guard} language={language} t={t} />
          </div>
        </>
      ) : state.loading && state.partial ? (
        <>
          <div className="whitespace-pre-wrap break-words font-serif text-[1.05rem] leading-relaxed">
            {state.partial}
            <span aria-hidden className="ml-0.5 inline-block h-[1.1em] w-[2px] translate-y-[0.2em] animate-pulse bg-foreground" />
          </div>
          <p className="mt-4 flex items-center gap-1.5 text-xs tabular-nums text-muted-foreground"><Clock aria-hidden="true" className="size-3.5 shrink-0" />{elapsed} {t.seconds}</p>
        </>
      ) : state.loading ? (
        <>
          <div className="space-y-2.5">
            {["w-full", "w-[92%]", "w-[96%]", "w-[70%]", "w-[88%]", "w-[60%]"].map((width) => (
              <Skeleton key={width} className={cn("h-4", width)} />
            ))}
          </div>
          <p className="mt-4 flex items-center gap-1.5 text-xs tabular-nums text-muted-foreground"><Clock aria-hidden="true" className="size-3.5 shrink-0" />{elapsed} {t.seconds}</p>
        </>
      ) : (
        <p className="text-sm text-muted-foreground">{t.waiting}</p>
      )}
    </section>
  );
}

function GoogleLogo() {
  return (
    <svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" className="!size-[18px]">
      <path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z" />
      <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z" />
      <path fill="#FBBC05" d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z" />
      <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z" />
    </svg>
  );
}

export function Index() {
  const { session, loading: authLoading, signOut } = useAuth();
  const userId = session?.user.id ?? null;
  const [language, setLanguage] = useState<Language>("en");
  const t = COPY[language];
  const [status, setStatus] = useState<Status>("idle");
  const [mode, setMode] = useState<Mode>("rewrite");
  const [brief, setBrief] = useState("");
  const [text, setText] = useState("");
  const [attempted, setAttempted] = useState(false);
  const [draftGuard, setDraftGuard] = useState<Guard | null>(null);
  const [blockedGuard, setBlockedGuard] = useState<Guard | null>(null);
  const [leftCard, setLeftCard] = useState<CardState>(IDLE_CARD);
  const [rightCard, setRightCard] = useState<CardState>(IDLE_CARD);
  const [dark, setDark] = useState(false);
  const [me, setMe] = useState<Me | null>(null);
  const [availability, setAvailability] = useState<Availability | null>(null);
  const [authError, setAuthError] = useState<BackendMessage | null>(null);
  const [serviceError, setServiceError] = useState<BackendMessage | null>(null);
  const [signingIn, setSigningIn] = useState(false);
  const [retryNonce, setRetryNonce] = useState(0);
  const runId = useRef(0);

  const clearResults = () => {
    setAttempted(false);
    setDraftGuard(null);
    setBlockedGuard(null);
    setLeftCard(IDLE_CARD);
    setRightCard(IDLE_CARD);
  };

  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
  }, [dark]);

  useEffect(() => {
    const saved = window.localStorage.getItem("tutur-language");
    setLanguage(saved === "en" || saved === "id" ? saved : navigator.language.toLowerCase().startsWith("id") ? "id" : "en");
  }, []);

  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);

  const switchLanguage = (next: Language) => {
    setLanguage(next);
    window.localStorage.setItem("tutur-language", next);
  };

  useEffect(() => {
    let active = true;
    let poll: number | undefined;
    runId.current += 1;
    clearResults();
    setMe(null);
    setAvailability(null);
    setServiceError(null);
    if (userId) setAuthError(null);

    const stopPolling = () => {
      if (poll !== undefined) window.clearInterval(poll);
      poll = undefined;
    };
    const valid = () => active;
    const showError = (error: unknown) => {
      if (error instanceof ApiError && error.status === 401) setAuthError(requestError(error));
      if (error instanceof ApiError && error.status === 503) setServiceError(error.backendMessage);
    };
    const applyAvailability = (next: Availability) => {
      setAvailability(next);
      if (next.open) setServiceError(null);
    };
    const startPolling = () => {
      stopPolling();
      const startedAt = Date.now();
      poll = window.setInterval(() => {
        void getHealth().then((health) => {
          if (!valid()) return;
          applyAvailability(health);
          if (!health.open) {
            setStatus("down");
            stopPolling();
            return;
          }
          if (health.gpu === "awake") {
            setStatus("ready");
            stopPolling();
          } else if (Date.now() - startedAt >= 240_000) {
            setStatus("down");
            stopPolling();
          }
        }).catch((error: unknown) => {
          if (!valid()) return;
          showError(error);
          if (error instanceof ApiError && error.status === 503) {
            setStatus("down");
            stopPolling();
          }
        });
      }, 5000);
    };

    const initialize = async () => {
      if (!userId) {
        setStatus("idle");
        try {
          const health = await getHealth();
          if (!valid()) return;
          applyAvailability(health);
          setStatus(health.gpu === "awake" ? "ready" : "idle");
        } catch (error) {
          if (!valid()) return;
          showError(error);
          setStatus("down");
        }
        return;
      }

      setStatus("warming");
      try {
        const current = await getMe();
        if (!valid()) return;
        setMe(current);
        applyAvailability(current);
        if (!current.open) {
          setStatus(current.gpu === "awake" ? "ready" : "idle");
          return;
        }
        const warm = await warmModel();
        if (!valid()) return;
        if (warm.gpu === "awake" || current.gpu === "awake") {
          setStatus("ready");
        } else {
          setStatus("warming");
          startPolling();
        }
      } catch (error) {
        if (!valid()) return;
        showError(error);
        setStatus("down");
      }
    };

    void initialize();
    return () => {
      active = false;
      stopPolling();
    };
  }, [userId, retryNonce]);

  const refreshMe = async () => {
    try {
      const current = await getMe();
      setMe(current);
      setAvailability(current);
      if (current.open) setServiceError(null);
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) setAuthError(requestError(error));
      if (error instanceof ApiError && error.status === 503) setServiceError(error.backendMessage);
    }
  };

  const switchMode = (nextMode: Mode) => {
    if (nextMode === mode) return;
    runId.current += 1;
    setMode(nextMode);
    clearResults();
  };

  const submit = async (seed: number) => {
    if (!session) return;
    const currentRun = ++runId.current;
    const currentMode = mode;
    const currentBrief = brief;
    const currentText = text;
    setAttempted(true);
    setDraftGuard(null);
    setBlockedGuard(null);
    setAuthError(null);

    const live = (set: (fn: (c: CardState) => CardState) => void) => (token: string) => {
      if (runId.current !== currentRun) return;
      set((card) => ({ ...card, partial: card.partial + token }));
    };
    const stopBlocked = (outcome: StreamOutcome & { blocked: true }) => {
      setBlockedGuard(blockedAsGuard(outcome.safety));
      setLeftCard(IDLE_CARD);
      setRightCard(IDLE_CARD);
    };
    const showSubmitError = (error: unknown) => {
      if (error instanceof ApiError && error.status === 401) setAuthError(requestError(error));
      if (error instanceof ApiError && error.status === 503) setServiceError(error.backendMessage);
    };

    try {
      if (currentMode === "rewrite") {
        setLeftCard(LOADING_CARD);
        setRightCard(LOADING_CARD);

        try {
          const outcome = await rewriteStream(
            { text: currentText, brief: currentBrief, seed, model: "tuturlm", mode: "rapikan" },
            {
              onToken: live(setRightCard),
              onDraftGuard: (guard) => {
                if (runId.current === currentRun) setDraftGuard(guard);
              },
            },
          );
          if (runId.current !== currentRun) return;
          if (outcome.blocked) {
            stopBlocked(outcome);
            return;
          }
          setRightCard(doneCard(outcome.answer));
        } catch (error) {
          if (runId.current !== currentRun) return;
          showSubmitError(error);
          setRightCard(errorCard(error));
        }

        try {
          const outcome = await rewriteStream(
            { text: currentText, brief: currentBrief, seed, model: "base", mode: "rapikan" },
            { onToken: live(setLeftCard) },
          );
          if (runId.current !== currentRun) return;
          if (outcome.blocked) {
            stopBlocked(outcome);
            return;
          }
          setLeftCard(doneCard(outcome.answer));
        } catch (error) {
          if (runId.current !== currentRun) return;
          showSubmitError(error);
          setLeftCard(errorCard(error));
        }
        return;
      }

      setLeftCard(LOADING_CARD);
      setRightCard(IDLE_CARD);
      let draft: ModelAnswer;

      try {
        const outcome = await writeStream({ brief: currentBrief, seed }, { onToken: live(setLeftCard) });
        if (runId.current !== currentRun) return;
        if (outcome.blocked) {
          stopBlocked(outcome);
          return;
        }
        draft = outcome.answer;
        setLeftCard(doneCard(outcome.answer));
        setRightCard(LOADING_CARD);
      } catch (error) {
        if (runId.current !== currentRun) return;
        showSubmitError(error);
        setLeftCard(errorCard(error));
        return;
      }

      try {
        const outcome = await rewriteStream(
          { text: draft.text, brief: currentBrief, seed, model: "tuturlm", mode: "tulis" },
          { onToken: live(setRightCard) },
        );
        if (runId.current !== currentRun) return;
        if (outcome.blocked) {
          setBlockedGuard(blockedAsGuard(outcome.safety));
          setRightCard(IDLE_CARD);
          return;
        }
        setRightCard(doneCard(outcome.answer));
      } catch (error) {
        if (runId.current !== currentRun) return;
        showSubmitError(error);
        setRightCard(errorCard(error));
      }
    } finally {
      if (runId.current === currentRun) await refreshMe();
    }
  };

  const signIn = async () => {
    setAuthError(null);
    setSigningIn(true);
    try {
      const result = await lovable.auth.signInWithOAuth("google", { redirect_uri: window.location.origin });
      if (result.error) setAuthError(result.error.message);
    } catch (error) {
      setAuthError(requestError(error));
    } finally {
      setSigningIn(false);
    }
  };

  const handleSignOut = async () => {
    runId.current += 1;
    setAuthError(null);
    await signOut();
  };

  const busy = leftCard.loading || rightCard.loading;
  const quota = me?.quota[mode === "rewrite" ? "rapikan" : "tulis"];
  const remaining = quota ? Math.max(0, quota.limit - quota.used) : null;
  const unavailableReason = serviceError ?? (availability && !availability.open
    ? availability.reason ?? t.unavailable
    : null);
  const hasInput = mode === "rewrite" ? text.trim().length > 0 : brief.trim().length > 0;
  const canSubmit = Boolean(session) && !busy && hasInput && remaining !== 0 && !unavailableReason;
  const hasCards =
    leftCard.loading || rightCard.loading || leftCard.answer !== null || rightCard.answer !== null ||
    leftCard.error !== null || rightCard.error !== null;
  const examples: { label: string; brief: string; text?: string }[] = mode === "rewrite" ? EXAMPLES : WRITE_EXAMPLES;
  const metadata = session?.user.user_metadata as { avatar_url?: unknown; picture?: unknown } | undefined;
  const avatarUrl = typeof metadata?.avatar_url === "string"
    ? metadata.avatar_url
    : typeof metadata?.picture === "string" ? metadata.picture : null;

  return (
    <div className="min-h-screen bg-background">
      <div className="mx-auto max-w-6xl px-4 py-8 sm:px-8 sm:py-12">
        <header className="flex flex-col-reverse gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex min-w-0 items-center gap-4">
            <div className="min-w-0">
            <h1 className="text-3xl font-semibold tracking-tight">
              tutur<span className="text-primary">.</span> <span className="font-normal text-muted-foreground">Studio</span>
            </h1>
            <p className="mt-2 max-w-2xl text-muted-foreground">{t.intro}</p>
            {language === "en" && <p className="mt-2 max-w-2xl text-xs text-muted-foreground">{t.indonesianNote}</p>}
            </div>
            <DraftIllustration />
          </div>
          <div className="flex shrink-0 flex-wrap items-center justify-end gap-2 self-end sm:self-auto">
            <StatusPill status={status} onRetry={() => setRetryNonce((value) => value + 1)} t={t} />
            {session && (
              <div className="flex items-center gap-2">
                {avatarUrl ? (
                  <Avatar className="size-7">
                    <AvatarImage src={avatarUrl} alt="" referrerPolicy="no-referrer" />
                    <AvatarFallback className="text-xs">{session.user.email?.slice(0, 1).toUpperCase() ?? "G"}</AvatarFallback>
                  </Avatar>
                ) : (
                  <span className="max-w-40 truncate text-xs text-muted-foreground">{session.user.email}</span>
                )}
                <Button variant="link" size="sm" className="h-auto px-1" onClick={() => void handleSignOut()}>{t.signOut}</Button>
              </div>
            )}
            <ToggleGroup
              type="single"
              size="sm"
              value={language}
              aria-label="Language"
              onValueChange={(value) => {
                if (value === "en" || value === "id") switchLanguage(value);
              }}
            >
              <ToggleGroupItem value="en" aria-label="EN" className="font-mono text-xs">EN</ToggleGroupItem>
              <ToggleGroupItem value="id" aria-label="ID" className="font-mono text-xs">ID</ToggleGroupItem>
            </ToggleGroup>
            <Button variant="ghost" size="icon" aria-label={t.switchTheme} onClick={() => setDark((value) => !value)}>
              {dark ? <Sun /> : <Moon />}
            </Button>
          </div>
        </header>

        <section className="mt-8 rounded-xl border bg-card p-5 sm:p-6">
          <Tabs value={mode} onValueChange={(value) => switchMode(value as Mode)}>
            <TabsList className="grid w-full grid-cols-2">
              <TabsTrigger value="rewrite" className="gap-1 text-xs sm:gap-1.5 sm:text-sm"><Wand2 aria-hidden="true" className="size-4 shrink-0" />{t.rewriteTab}</TabsTrigger>
              <TabsTrigger value="write" className="gap-1 text-xs sm:gap-1.5 sm:text-sm"><PenLine aria-hidden="true" className="size-4 shrink-0" />{t.writeTab}</TabsTrigger>
            </TabsList>
          </Tabs>
          <p className="mt-4 text-sm text-muted-foreground">
            {mode === "rewrite" ? t.rewriteHelper : t.writeHelper}
          </p>

          <div className="mt-5 space-y-2">
            <Label htmlFor="brief">{mode === "rewrite" ? t.briefOptional : t.brief}</Label>
            <Textarea
              id="brief"
              rows={mode === "rewrite" ? 2 : 4}
              maxLength={MAX_BRIEF}
              required={mode === "write"}
              value={brief}
              onChange={(event) => setBrief(event.target.value.slice(0, MAX_BRIEF))}
              placeholder={t.briefPlaceholder}
            />
          </div>

          {mode === "rewrite" && (
            <div className="mt-5 space-y-2">
              <div className="flex items-baseline justify-between">
                <Label htmlFor="text">{t.textToRewrite}</Label>
                <span className="text-xs tabular-nums text-muted-foreground">{text.length} / {MAX_TEXT}</span>
              </div>
              <Textarea
                id="text"
                rows={8}
                maxLength={MAX_TEXT}
                value={text}
                onChange={(event) => setText(event.target.value.slice(0, MAX_TEXT))}
              />
            </div>
          )}

          <div className="mt-4 flex flex-wrap gap-2">
            <span className="self-center text-xs text-muted-foreground">{t.examples}</span>
            {examples.map((example, index) => (
              <Button
                key={example.label}
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  setBrief(example.brief.slice(0, MAX_BRIEF));
                  if (example.text !== undefined) setText(example.text.slice(0, MAX_TEXT));
                }}
                className="rounded-full hover:border-primary hover:text-primary"
              >
                {t.exampleLabels[mode][index] ?? example.label}
              </Button>
            ))}
          </div>

          <div className="mt-6">
            {unavailableReason ? (
              <Alert className="border-transparent bg-muted text-muted-foreground">
                <AlertDescription>{localizeMessage(unavailableReason, language)}</AlertDescription>
              </Alert>
            ) : !session ? (
              <div>
                <Button
                  disabled={authLoading || signingIn}
                  onClick={() => void signIn()}
                  className="h-10 gap-2.5 border border-[#747775] bg-white px-3 text-sm font-medium text-[#1F1F1F] shadow-none hover:opacity-90 dark:border-[#8E918F] dark:bg-[#131314] dark:text-[#E3E3E3]"
                >
                  {signingIn ? <Loader2 className="animate-spin" /> : <GoogleLogo />}
                  {t.signIn}
                </Button>
                <p className="mt-2 flex items-center gap-1.5 text-xs text-muted-foreground"><Gift aria-hidden="true" className="size-3.5 shrink-0" />{t.signInNote}</p>
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-3">
                <Button disabled={!canSubmit} onClick={() => void submit(7)}>
                  {busy && <Loader2 className="animate-spin" />}
                  {mode === "rewrite" ? t.rewrite : t.write}
                </Button>
                {attempted && !busy && (
                  <Button variant="ghost" disabled={!canSubmit} onClick={() => void submit(1 + Math.floor(Math.random() * 1_000_000))}>
                    {t.tryAgain}
                  </Button>
                )}
                {quota && (
                  <span className="text-xs tabular-nums text-muted-foreground">{t.leftToday}: {remaining}/{quota.limit}</span>
                )}
              </div>
            )}
            {authError && (
              <Alert variant="destructive" className="mt-3">
                <AlertDescription>{localizeMessage(authError, language)}</AlertDescription>
              </Alert>
            )}
          </div>

          <p className="mt-4 flex items-start gap-1.5 text-xs text-muted-foreground"><Lock aria-hidden="true" className="size-3.5 shrink-0" />{t.privacy}</p>
        </section>

        <HowItWorks key={userId ?? "signed-out"} defaultOpen={!session} language={language} mode={mode} t={t} />

        {blockedGuard && (
          <Alert variant="destructive" className="mt-8 rounded-xl border-destructive/40 bg-destructive/10">
            <AlertDescription>
              {t.blocked} {"error" in blockedGuard ? "-" : blockedGuard.safety.join(", ")}. {t.blockedSuffix}
            </AlertDescription>
          </Alert>
        )}

        {hasCards && (
          <div className="mt-8">
            {busy && (
              <p className="mb-4 text-sm text-muted-foreground">
                {mode === "write" ? t.writeLoading : t.rewriteLoading}
              </p>
            )}
            {mode === "rewrite" && draftGuard && (
              <div className="mb-4 flex flex-wrap items-center gap-1.5">
                <span className="mr-1 inline-flex items-center gap-1 text-sm text-muted-foreground"><ShieldCheck aria-hidden="true" className="size-4 shrink-0" />{t.originalDraft}</span>
                <GuardBadges guard={draftGuard} language={language} t={t} />
              </div>
            )}
            <div className={cn("flex gap-5 md:grid md:grid-cols-2", mode === "rewrite" ? "flex-col-reverse" : "flex-col")}>
              <ResultCard
                title={mode === "rewrite" ? t.baseCard : t.draftCard}
                state={leftCard}
                language={language}
                t={t}
              />
              <ResultCard
                title={mode === "rewrite" ? "TuturLM" : t.rewrittenCard}
                state={rightCard}
                language={language}
                t={t}
                highlight
              />
            </div>
            {mode === "write" && (
              <p className="mt-5 max-w-3xl text-xs leading-relaxed text-muted-foreground">{t.writeModeNote}</p>
            )}
            <p className="mt-5 max-w-3xl text-xs leading-relaxed text-muted-foreground">{t.honesty}</p>
          </div>
        )}

        <footer className="mt-16 border-t pt-6 text-xs text-muted-foreground">
          <div className="flex flex-wrap gap-4">
            {(Object.keys(LINKS) as (keyof typeof LINKS)[]).map((key) => {
              const url = LINKS[key];
              return url ? (
                <a key={key} href={url} target="_blank" rel="noreferrer" className="underline-offset-4 hover:text-foreground hover:underline">{key}</a>
              ) : (
                <span key={key}>{key}</span>
              );
            })}
          </div>
          <p className="mt-3">{t.footer}</p>
        </footer>
      </div>
    </div>
  );
}

function StatusPill({ status, onRetry, t }: { status: Status; onRetry: () => void; t: InterfaceCopy }) {
  if (status === "idle") return null;
  if (status === "warming") {
    return (
      <Badge className="gap-1.5 rounded-full border-transparent bg-warning font-medium text-warning-foreground"><Loader2 aria-hidden="true" className="size-3.5 animate-spin" />{t.waking}</Badge>
    );
  }
  if (status === "ready") {
    return <Badge className="gap-1.5 rounded-full border-transparent bg-success font-medium text-success-foreground"><CircleCheck aria-hidden="true" className="size-3.5" />{t.ready}</Badge>;
  }
  return (
    <Badge className="gap-1 rounded-full border-transparent bg-destructive/10 font-medium text-destructive">
      <CircleAlert aria-hidden="true" className="size-3.5" />{t.unreachable}
      <Button variant="link" size="sm" onClick={onRetry} className="h-auto px-1 py-0 text-xs text-destructive">
        {t.retry}
      </Button>
    </Badge>
  );
}
