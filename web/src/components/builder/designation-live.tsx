"use client";

import { useState } from "react";

import type { Citation, DesignationAnswers, DesignationView } from "@/api";
import { live } from "@/api/http";
import { DualDate } from "@/components/ds/format-parts";
import { Tag } from "@/components/ds/tag";
import { useWorkspace } from "@/components/shell/workspace-context";
import { Button, buttonClass } from "@/components/ui/button";
import { useI18n, type MessageId } from "@/i18n";
import { cn } from "@/lib/format";

import { BLD_ERRORS, errorId, field } from "./parts";

function SourceNote({ citation }: { citation: Citation }) {
  const { t } = useI18n();
  return (
    <details className="text-sm">
      <summary className="min-touch flex w-fit cursor-pointer items-center font-semibold text-stamp">{t("dq.source")}</summary>
      <div className="flex flex-col gap-1.5 border-l-2 border-line-strong pb-1 pl-3">
        <blockquote lang="en">{citation.excerpt}</blockquote>
        <a href={citation.url} target="_blank" rel="noreferrer" className="w-fit text-stamp underline underline-offset-2">
          {citation.title}
        </a>
        {!citation.verified && <span className="text-muted">{t("dq.unreviewed")}</span>}
      </div>
    </details>
  );
}

function YesNo({ label, value, onChange, disabled }: { label: string; value: boolean | undefined; onChange: (value: boolean) => void; disabled: boolean }) {
  const { t } = useI18n();
  return (
    <fieldset disabled={disabled} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
      <legend className="float-left mr-auto">{label}</legend>
      <div className="flex gap-4">
        {([true, false] as const).map((option) => (
          <label key={String(option)} className="min-touch flex cursor-pointer items-center gap-2">
            <input type="radio" checked={value === option} onChange={() => onChange(option)} className="size-4 accent-stamp" />
            {t(option ? "action.yes" : "dq.no")}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function Questions({ saved, canManage }: { saved: DesignationAnswers; canManage: boolean }) {
  const { t } = useI18n();
  const { workspace } = useWorkspace();
  const [answers, setAnswers] = useState(saved);
  const [pct, setPct] = useState(saved.founderPct === undefined ? "" : String(saved.founderPct));
  const [failed, setFailed] = useState<MessageId | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (patch: DesignationAnswers) => setAnswers((current) => ({ ...current, ...patch }));

  async function save(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setFailed(null);
    try {
      const licensed = answers.status === "licensed";
      await live.setDesignationAnswers(workspace.id, {
        ...answers,
        founderPct: pct.trim() === "" ? undefined : Number(pct),
        establishedOn: licensed && answers.establishedOn ? answers.establishedOn : undefined,
      });
    } catch (error) {
      setFailed(errorId(error, BLD_ERRORS, "bld.err"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={save} className="flex flex-col gap-3">
      <h3 className="font-display text-lg font-semibold">{t("dq.title")}</h3>
      <p className="max-w-2xl text-sm text-muted">{t("dq.sub")}</p>
      <YesNo label={t("dq.definition")} value={answers.fitsDefinition} onChange={(fitsDefinition) => set({ fitsDefinition })} disabled={!canManage} />
      <YesNo label={t("dq.owner")} value={answers.ownsProduct} onChange={(ownsProduct) => set({ ownsProduct })} disabled={!canManage} />
      <label className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        {t("dq.founderPct")}
        <input type="number" min={0} max={100} step="any" value={pct} onChange={(event) => setPct(event.target.value)} disabled={!canManage} className={cn(field, "num w-28")} />
      </label>
      <YesNo label={t("dq.public")} value={answers.publicCompany} onChange={(publicCompany) => set({ publicCompany })} disabled={!canManage} />
      <fieldset disabled={!canManage} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <legend className="float-left mr-auto">{t("dq.status")}</legend>
        <div className="flex flex-wrap gap-x-4">
          {(["unregistered", "licensed"] as const).map((status) => (
            <label key={status} className="min-touch flex cursor-pointer items-center gap-2">
              <input type="radio" checked={answers.status === status} onChange={() => set({ status })} className="size-4 accent-stamp" />
              {t(`dq.status.${status}`)}
            </label>
          ))}
        </div>
      </fieldset>
      {answers.status === "licensed" && (
        <label className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
          {t("dq.established")}
          <input type="date" value={answers.establishedOn ?? ""} onChange={(event) => set({ establishedOn: event.target.value })} disabled={!canManage} className={cn(field, "num")} />
        </label>
      )}
      {failed && (
        <p role="alert" className="text-sm text-contradictory">
          {t(failed)}
        </p>
      )}
      {canManage && (
        <Button type="submit" disabled={busy} className="w-fit">
          {t("dq.save")}
        </Button>
      )}
    </form>
  );
}

/** Designation in the product: the builder's answers, checked against quoted law, with every source one tap away. */
export function DesignationLive({ designation, canManage }: { designation: DesignationView; canManage: boolean }) {
  const { t } = useI18n();
  const { workspace } = useWorkspace();
  const fails = designation.criteria.some((c) => c.passes === false);
  const detail: MessageId | null = fails ? "dq.conflict.d" : designation.result === "cannot_tell" ? "dq.unanswered.d" : designation.result === "likely_eligible" ? "dq.likely.d" : null;
  return (
    <>
      <Questions key={JSON.stringify(designation.answers)} saved={designation.answers ?? {}} canManage={canManage} />
      <div role="status" className="rounded-sheet flex flex-col gap-1 bg-paper p-4 ring-1 ring-line-strong">
        <strong className="font-display text-xl">{t(`bld.dz.result.${designation.result}` as MessageId)}</strong>
        {detail && <span className="text-sm">{t(detail)}</span>}
      </div>
      {designation.answerExpectedBy && (
        <p className="text-sm">
          <strong>{t("dq.expected")}</strong> <DualDate iso={designation.answerExpectedBy} />. {t("dq.expected.d")}
        </p>
      )}
      <div>
        <p className="mb-2 text-sm text-muted">{t("dq.english")}</p>
        <ul className="ledger-rule">
          {designation.criteria.map((c) => (
            <li key={c.id} className="flex flex-col gap-1 py-3 first:pt-0">
              <span className="flex flex-wrap items-start justify-between gap-2">
                <strong lang="en">{c.title}</strong>
                <Tag highlight={c.passes === false}>{t(c.passes === false ? "dq.fails" : c.passes ? "dq.fits" : "bld.dz.status.needs_answer")}</Tag>
              </span>
              <span lang="en" className="text-sm">
                {c.body}
              </span>
              {c.citation && <SourceNote citation={c.citation} />}
            </li>
          ))}
        </ul>
      </div>
      <details className="rounded-sheet ring-1 ring-line">
        <summary className="min-touch flex cursor-pointer items-center px-4 font-semibold">{t("dq.facts")}</summary>
        <ul className="ledger-rule px-4 pb-4">
          {designation.facts?.map((fact) => (
            <li key={fact.id} className="flex flex-col gap-1 py-3">
              <strong lang="en">{fact.title}</strong>
              <span lang="en" className="text-sm">
                {fact.body}
              </span>
              <SourceNote citation={fact.citation} />
            </li>
          ))}
        </ul>
      </details>
      {canManage && (
        <div className="flex flex-col gap-3">
          <h3 className="font-display text-lg font-semibold">{t("bld.dz.pack.title")}</h3>
          <p className="max-w-2xl text-sm text-muted">{t("dq.pack.d")}</p>
          <a href={live.packUrl(workspace.id)} download className={buttonClass("secondary", "sm", "w-fit")}>
            {t("dq.pack.go")}
          </a>
        </div>
      )}
    </>
  );
}
