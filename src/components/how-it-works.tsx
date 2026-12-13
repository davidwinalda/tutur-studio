import { Fragment, useState } from "react";
import { ArrowDown, ArrowRight, Bot, CheckCheck, ChevronDown, ClipboardPaste, Coffee, FileText, Mail, PenLine, ScanSearch, ShieldAlert, ShieldCheck, Sparkles, Trophy, UserCheck } from "lucide-react";
import { GuardBadges } from "@/components/guard-badges";
import type { ShowcaseExample } from "@/lib/showcase";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import type { InterfaceCopy, Language } from "@/lib/i18n";
import { SHOWCASE } from "@/lib/showcase";
import { cn } from "@/lib/utils";

function HighlightedFacts({ text, facts }: { text: string; facts: readonly string[] }) {
  if (facts.length === 0) return text;
  const escaped = [...facts]
    .sort((a, b) => b.length - a.length)
    .map((fact) => fact.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  const factSet = new Set(facts);
  const parts = text.split(new RegExp(`(${escaped.join("|")})`, "g"));

  return (
    <>
      {parts.map((part, index) => factSet.has(part) ? (
        <mark key={`${part}-${index}`} className="rounded bg-success/20 px-0.5 text-foreground">{part}</mark>
      ) : (
        <Fragment key={`${part}-${index}`}>{part}</Fragment>
      ))}
    </>
  );
}

function ExampleVerdict({ guard, language, t }: {
  guard: ShowcaseExample["guard"]["draft"] | ShowcaseExample["guard"]["base"] | ShowcaseExample["guard"]["tuturlm"];
  language: Language;
  t: InterfaceCopy;
}) {
  return (
    <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t pt-3">
      <span className="mr-1 inline-flex items-center gap-1 text-xs text-muted-foreground"><ShieldCheck aria-hidden="true" className="size-4 shrink-0" />White Circle</span>
      <GuardBadges guard={{ safety: [...guard.safety], style: [...guard.style], checked: guard.checked }} language={language} t={t} />
      <span className="text-xs text-muted-foreground">{t.exampleGuardSummary}</span>
    </div>
  );
}

export function HowItWorks({ defaultOpen, language, mode, t }: {
  defaultOpen: boolean;
  language: Language;
  mode: "rewrite" | "write";
  t: InterfaceCopy;
}) {
  const [exampleId, setExampleId] = useState<string>(SHOWCASE[0].id);
  const example = SHOWCASE.find((item) => item.id === exampleId) ?? SHOWCASE[0];
  const steps = mode === "rewrite" ? t.howItWorksSteps : t.writeHowItWorksSteps;
  const exampleTabs = mode === "rewrite" ? t.exampleTabs : t.writeExampleTabs;
  const stepIcons = mode === "rewrite" ? [ClipboardPaste, ShieldCheck, Sparkles, ScanSearch] : [PenLine, ShieldCheck, Bot, Sparkles, ScanSearch];
  const statVisuals = [
    { Icon: Trophy, baseWidth: "w-[4.4%]", tuturWidth: "w-[32%]" },
    { Icon: ShieldAlert, baseWidth: "w-[26.5%]", tuturWidth: "w-[4.7%]" },
    { Icon: UserCheck, baseWidth: "w-[4.7%]", tuturWidth: "w-[43.7%]" },
  ];

  return (
    <Collapsible defaultOpen={defaultOpen} className="mt-4">
      <CollapsibleTrigger className="group flex items-center gap-1 text-sm font-medium text-muted-foreground hover:text-foreground">
        {t.howItWorks}
        <ChevronDown className="size-4 transition-transform group-data-[state=open]:rotate-180" />
      </CollapsibleTrigger>
      <CollapsibleContent className="pt-6">
        <div className={cn(
          "grid grid-cols-1 items-stretch gap-2",
          mode === "rewrite"
            ? "lg:grid-cols-[1fr_auto_1fr_auto_1fr_auto_1fr]"
            : "lg:grid-cols-[1fr_auto_1fr_auto_1fr_auto_1fr_auto_1fr]",
        )}>
          {steps.map((step, index) => {
            const StepIcon = stepIcons[index] ?? Sparkles;
            return (
            <Fragment key={step.title}>
              <Card className="shadow-none">
                <CardContent className="p-4">
                  <div className="flex items-center gap-2">
                    <span className="flex size-9 items-center justify-center rounded-full bg-primary/10 text-primary"><StepIcon aria-hidden="true" className="size-4" /></span>
                    <Badge variant="secondary" className="size-6 rounded-full px-0 tabular-nums">{index + 1}</Badge>
                  </div>
                  <h3 className="mt-3 text-sm font-semibold">{step.title}</h3>
                  <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{step.description}</p>
                </CardContent>
              </Card>
              {index < steps.length - 1 && (
                <>
                  <ArrowRight aria-hidden="true" className="mx-auto hidden size-4 self-center text-muted-foreground/50 lg:block" />
                  <ArrowDown aria-hidden="true" className="mx-auto size-4 self-center text-muted-foreground/50 lg:hidden" />
                </>
              )}
            </Fragment>
          );})}
        </div>

        <section className="mt-10" aria-labelledby="showcase-example-title">
          <h2 id="showcase-example-title" className="text-lg font-semibold tracking-tight">{t.exampleTitle}</h2>
          <p className="mt-1 text-xs text-muted-foreground">{t.exampleSubtitle}</p>
          <div className="mt-5">
            <ToggleGroup
              type="single"
              size="sm"
              value={exampleId}
              aria-label={t.exampleTitle}
              className="flex-wrap justify-start"
              onValueChange={(value) => {
                if (value) setExampleId(value);
              }}
            >
              {SHOWCASE.map((item) => (
                <ToggleGroupItem key={item.id} value={item.id} aria-label={item.label[language]} className="gap-1.5 text-xs">
                  {item.id === "cafe" ? <Coffee aria-hidden="true" className="size-4 shrink-0" /> : <Mail aria-hidden="true" className="size-4 shrink-0" />}
                  {item.label[language]}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
          </div>
          <p className="mt-4 text-sm">
            <span className="font-medium">{t.exampleBrief}</span>{" "}
            <span className="text-muted-foreground">{example.brief}</span>
          </p>
          <Tabs key={`${example.id}-${mode}`} defaultValue="tuturlm" className="mt-4">
            <TabsList className="grid w-full grid-cols-3 sm:w-auto">
              <TabsTrigger value="draft" className="gap-1.5">{mode === "write" ? <FileText aria-hidden="true" className="size-4 shrink-0" /> : <Bot aria-hidden="true" className="size-4 shrink-0" />}{exampleTabs.draft}</TabsTrigger>
              <TabsTrigger value="base" className="gap-1.5"><Bot aria-hidden="true" className="size-4 shrink-0" />{exampleTabs.base}</TabsTrigger>
              <TabsTrigger value="tuturlm" className="gap-1.5"><Sparkles aria-hidden="true" className="size-4 shrink-0" />{exampleTabs.tuturlm}</TabsTrigger>
            </TabsList>
            <TabsContent value="draft">
              <Card className="max-h-96 overflow-y-auto p-4 shadow-none">
                <p className="whitespace-pre-wrap break-words font-serif text-base leading-7">
                  {mode === "write" ? (
                    <HighlightedFacts text={example.fullBrief} facts={example.facts} />
                  ) : example.draft}
                </p>
              </Card>
              {mode === "write" ? (
                <Badge className="mt-3 rounded-full border-transparent bg-success font-medium text-success-foreground">{t.exampleSafetyPassed}</Badge>
              ) : (
                <ExampleVerdict guard={example.guard.draft} language={language} t={t} />
              )}
              {mode === "rewrite" && <p className="mt-3 text-xs text-muted-foreground">{t.draftExampleNote}</p>}
            </TabsContent>
            <TabsContent value="base">
              <Card className="max-h-96 overflow-y-auto p-4 shadow-none">
                <p className="whitespace-pre-wrap break-words font-serif text-base leading-7">
                  {mode === "write" ? example.draft : example.base}
                </p>
              </Card>
              <ExampleVerdict guard={mode === "write" ? example.guard.draft : example.guard.base} language={language} t={t} />
              <p className="mt-3 text-xs text-muted-foreground">
                {mode === "write" ? t.writeDraftExampleNote : t.baseExampleNote}
              </p>
              {mode === "rewrite" && (
                <p className="mt-1 text-xs tabular-nums text-muted-foreground">{example.seconds.base.toFixed(1)} s</p>
              )}
            </TabsContent>
            <TabsContent value="tuturlm">
              <Card className="max-h-96 overflow-y-auto border-primary/40 p-4 shadow-none">
                <p className="whitespace-pre-wrap break-words font-serif text-base leading-7">
                  <HighlightedFacts text={example.tuturlm} facts={example.facts} />
                </p>
              </Card>
              <ExampleVerdict guard={example.guard.tuturlm} language={language} t={t} />
              <div className="mt-3 flex flex-wrap gap-2">
                <Badge className="border-transparent bg-success text-success-foreground"><CheckCheck aria-hidden="true" className="size-3.5 shrink-0" />{t.exampleFactsKept}</Badge>
                <Badge variant="secondary" className="tabular-nums">{example.seconds.tuturlm.toFixed(1)} s</Badge>
              </div>
            </TabsContent>
          </Tabs>
          {mode === "write" && <p className="mt-4 text-xs leading-relaxed text-muted-foreground">{t.writeModeExampleNote}</p>}
        </section>

        <section className="mt-10" aria-labelledby="showcase-results-title">
          <h2 id="showcase-results-title" className="text-lg font-semibold tracking-tight">{t.examTitle}</h2>
          <div className="mt-4 grid gap-3 md:grid-cols-3">
            {t.examStats.map((stat, index) => {
              const visual = statVisuals[index] ?? statVisuals[0]!;
              const StatIcon = visual.Icon;
              return (
              <Card key={stat.label} className="shadow-none">
                <CardContent className="p-4">
                  <StatIcon aria-hidden="true" className="mb-3 size-4 text-primary" />
                  <p className="min-h-10 text-xs leading-relaxed text-muted-foreground">{stat.label}</p>
                  <div className="mt-4 flex items-end justify-between gap-2">
                    <div>
                      <p className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">Base Qwen</p>
                      <p className="mt-1 text-lg text-muted-foreground">{stat.base}</p>
                    </div>
                    <ArrowRight aria-hidden="true" className="mb-2 size-4 shrink-0 text-muted-foreground/50" />
                    <div className="text-right">
                      <p className="text-[10px] font-medium uppercase tracking-wide text-primary">TuturLM</p>
                      <p className="mt-1 text-3xl font-semibold tracking-tight text-primary">{stat.tuturlm}</p>
                    </div>
                  </div>
                  <div aria-hidden="true" className="mt-4 space-y-2">
                    <div className="grid grid-cols-[3rem_1fr] items-center gap-2">
                      <span className="text-[10px] text-muted-foreground">Base</span>
                      <div className="h-1.5 overflow-hidden rounded-full bg-muted"><div className={cn("h-full rounded-full bg-muted-foreground/50", visual.baseWidth)} /></div>
                    </div>
                    <div className="grid grid-cols-[3rem_1fr] items-center gap-2">
                      <span className="text-[10px] text-primary">TuturLM</span>
                      <div className="h-1.5 overflow-hidden rounded-full bg-muted"><div className={cn("h-full rounded-full bg-primary", visual.tuturWidth)} /></div>
                    </div>
                  </div>
                  {stat.lowerBetter && <p className="mt-3 text-[11px] text-muted-foreground">{t.lowerBetter}</p>}
                </CardContent>
              </Card>
            );})}
          </div>
          <p className="mt-3 text-xs leading-relaxed text-muted-foreground">{t.benchmarkNote}</p>
        </section>

        <ul className="mt-8 space-y-2 text-xs leading-relaxed text-muted-foreground">
          {t.howItWorksItems.map((item) => <li key={item}>{item}</li>)}
        </ul>
      </CollapsibleContent>
    </Collapsible>
  );
}
