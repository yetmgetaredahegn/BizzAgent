"use client";

import { useState } from "react";

import type { DesignationReadiness, ReadinessId } from "@/api";
import { live } from "@/api/http";
import { useWorkspace } from "@/components/shell/workspace-context";
import { Button } from "@/components/ui/button";
import { useI18n, type MessageId } from "@/i18n";
import { cn } from "@/lib/format";

import { area, BLD_ERRORS, errorId } from "./parts";
import { SourceNote } from "./source-note";

/** What the builder can show for each Early-Stage criterion, and the most points it could earn. */
export function ReadinessPanel({ readiness, canManage }: { readiness: DesignationReadiness; canManage: boolean }) {
  const { t } = useI18n();
  const { workspace } = useWorkspace();
  const [failed, setFailed] = useState<MessageId | null>(null);
  const [busy, setBusy] = useState(false);
  const { atMost, passMark, recorded } = readiness;
  const next = readiness.criteria.find((c) => c.id === readiness.missing[0]);

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setFailed(null);
    try {
      await live.setReadiness(workspace.id, Object.fromEntries(readiness.criteria.map((c) => [c.id, String(form.get(c.id) ?? "")])));
    } catch (error) {
      setFailed(errorId(error, BLD_ERRORS, "bld.err"));
    } finally {
      setBusy(false);
    }
  }

  const known: Partial<Record<ReadinessId, string>> = {
    ...(recorded.interviews > 0 && { problem: t("rdy.known.problem", { yes: recorded.withProblem, n: recorded.interviews }) }),
    ...(recorded.rounds > 1 && { pivot: t("rdy.known.pivot", { n: recorded.rounds }) }),
  };

  return (
    <form onSubmit={save} className="flex flex-col gap-4">
      <h3 className="font-display text-lg font-semibold">{t("rdy.title")}</h3>
      <p className="max-w-2xl text-sm text-muted">{t("rdy.sub")}</p>
      <div role="status" className="rounded-sheet flex flex-col gap-1 bg-paper p-4 ring-1 ring-line-strong">
        <strong className="font-display text-xl">{t("rdy.total", { n: atMost })}</strong>
        <span className="text-sm">{t(readiness.enough ? "rdy.enough" : "rdy.short", { mark: passMark })}</span>
        {!readiness.enough && next && <span className="text-sm">{t("rdy.next", { item: t(`rdy.c.${next.id}`), points: next.points })}</span>}
      </div>
      <SourceNote citation={readiness.citation} />
      <ul className="flex flex-col gap-4">
        {readiness.criteria.map((c) => (
          <li key={c.id} className="flex flex-col gap-1">
            <label htmlFor={`rdy-${c.id}`} className="flex flex-wrap items-baseline justify-between gap-2">
              <strong>{t(`rdy.c.${c.id}`)}</strong>
              <span className="text-sm text-muted">{t("rdy.points", { n: c.points })}</span>
            </label>
            <span id={`rdy-${c.id}-hint`} className="text-sm text-muted">
              {t(`rdy.h.${c.id}`)} {known[c.id]}
            </span>
            <textarea id={`rdy-${c.id}`} name={c.id} aria-describedby={`rdy-${c.id}-hint`} rows={2} maxLength={500} defaultValue={c.evidence} readOnly={!canManage} className={cn(area, "w-full")} />
          </li>
        ))}
      </ul>
      {failed && (
        <p role="alert" className="text-sm text-contradictory">
          {t(failed)}
        </p>
      )}
      {canManage && (
        <Button type="submit" size="sm" disabled={busy} className="w-fit">
          {t("rdy.save")}
        </Button>
      )}
      <a href={readiness.directive} target="_blank" rel="noreferrer" className="w-fit text-sm text-stamp underline underline-offset-2">
        {t("rdy.directive")}
      </a>
    </form>
  );
}
