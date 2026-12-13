import { Badge } from "@/components/ui/badge";
import { CircleCheck, TriangleAlert } from "lucide-react";
import { translateBadge, type Guard } from "@/lib/api";
import type { InterfaceCopy, Language } from "@/lib/i18n";

export function GuardBadges({ guard, language, t }: { guard: Guard; language: Language; t: InterfaceCopy }) {
  if ("error" in guard)
    return <Badge className="rounded-full border-transparent bg-muted font-medium text-muted-foreground">{t.guardUnavailable}</Badge>;
  const names = Array.from(new Set(guard.style.map((name) => language === "id" ? translateBadge(name) : name)));
  if (names.length === 0) return <Badge className="gap-1 rounded-full border-transparent bg-success font-medium text-success-foreground"><CircleCheck aria-hidden="true" className="size-3.5 shrink-0" />{t.noStyleNotes}</Badge>;
  return (
    <>
      {names.map((n) => (
        <Badge key={n} className="gap-1 rounded-full border-transparent bg-warning font-medium text-warning-foreground"><TriangleAlert aria-hidden="true" className="size-3.5 shrink-0" />{n}</Badge>
      ))}
    </>
  );
}

