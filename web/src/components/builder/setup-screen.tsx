"use client";

import { useState } from "react";

import { api, type ArtifactDetail, type EquityView, type Founder, type Milestone, type MilestoneKind, type SetupView } from "@/api";
import { LIVE } from "@/api/mode";
import { useQuery } from "@/api/use-query";
import { CalcResultRow } from "@/components/ds/calc-tape";
import { CostTicket } from "@/components/ds/cost-ticket";
import { DualDate } from "@/components/ds/format-parts";
import { Page, Panel } from "@/components/ds/page";
import { ReceiptTape } from "@/components/ds/receipt-tape";
import { EmptyState } from "@/components/ds/states";
import { Tag } from "@/components/ds/tag";
import { LaunchView, LegalView } from "@/components/file/views/checklists";
import { useWorkspace } from "@/components/shell/workspace-context";
import { Button, buttonClass, ButtonLink } from "@/components/ui/button";
import { useI18n, type MessageId } from "@/i18n";
import { equitySplit } from "@/lib/calc";
import { cn } from "@/lib/format";
import { formatCalcValue } from "@/lib/format-calc";

import { DesignationLive } from "./designation-live";
import { BLD_ERRORS, errorId, field } from "./parts";

function ErrorLine({ id }: { id: MessageId | null }) {
  const { t } = useI18n();
  if (!id) return null;
  return (
    <p role="alert" className="text-sm text-contradictory">
      {t(id)}
    </p>
  );
}

// ---------------------------------------------------------------------------
// Ownership and vesting
// ---------------------------------------------------------------------------

function EquityTape({ equity }: { equity: EquityView }) {
  const { t } = useI18n();
  const { plan, split } = equity;
  return (
    <div className="flex flex-col gap-3">
      <ReceiptTape
        caption={t("calc.caption")}
        lines={plan.founders.map((f, i) => ({ label: f.name, op: i === 0 ? undefined : "+", value: formatCalcValue(f.pct, "percent") }))}
        total={{ label: t("bld.eq.total"), value: formatCalcValue(split.value, "percent") }}
      />
      {split.warnings.map((warning) => (
        <p key={warning} role="note" className="text-sm font-semibold text-contradictory">
          {t(warning as MessageId)}
        </p>
      ))}
      <ul className="flex flex-col gap-2">
        {equity.vested.map((v) => (
          <li key={v.name}>
            <CalcResultRow label={t("bld.eq.vestedOf", { name: v.name, pct: v.pct })} calc={v.vestedPct} />
          </li>
        ))}
      </ul>
    </div>
  );
}

function EquityForm({ equity, canManage }: { equity: EquityView; canManage: boolean }) {
  const { t } = useI18n();
  const { workspace } = useWorkspace();
  const [founders, setFounders] = useState<{ name: string; pct: string }[]>(() =>
    equity.plan.founders.length > 0 ? equity.plan.founders.map((f) => ({ name: f.name, pct: String(f.pct) })) : [{ name: "", pct: "" }],
  );
  const [vest, setVest] = useState(String(equity.plan.vestMonths));
  const [cliff, setCliff] = useState(String(equity.plan.cliffMonths));
  const [start, setStart] = useState(equity.plan.startedAt);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<MessageId | null>(null);

  const parsed: Founder[] = founders.map((f) => ({ name: f.name.trim(), pct: Number(f.pct) }));
  const started = founders.some((f) => f.pct.trim() !== "");
  let total: number | null = null;
  try {
    total = parsed.length > 0 && parsed.every((f) => Number.isFinite(f.pct) && f.pct >= 0 && f.pct <= 100) ? equitySplit(parsed).value : null;
  } catch {
    total = null;
  }

  async function save() {
    setBusy(true);
    setFailed(null);
    try {
      await api.setEquity(workspace.id, { founders: parsed, vestMonths: Number(vest), cliffMonths: Number(cliff), startedAt: start });
    } catch (error) {
      setFailed(errorId(error, BLD_ERRORS, "bld.err"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
    >
      <ul className="flex flex-col gap-3">
        {founders.map((founder, i) => (
          <li key={i} className="grid grid-cols-[minmax(0,1fr)_6rem_auto] items-end gap-3">
            <label className="flex flex-col gap-1 text-sm">
              <span className="text-muted">{t("bld.eq.founder", { n: i + 1 })}</span>
              <input
                value={founder.name}
                aria-label={`${t("bld.eq.founder", { n: i + 1 })}: ${t("bld.eq.name")}`}
                onChange={(event) => setFounders((c) => c.map((f, j) => (j === i ? { ...f, name: event.target.value } : f)))}
                disabled={!canManage}
                className={field}
              />
            </label>
            <label className="flex flex-col gap-1 text-sm">
              <span className="text-muted">{t("bld.eq.pct")}</span>
              <input
                inputMode="decimal"
                value={founder.pct}
                onChange={(event) => setFounders((c) => c.map((f, j) => (j === i ? { ...f, pct: event.target.value } : f)))}
                disabled={!canManage}
                className={cn(field, "num")}
              />
            </label>
            {canManage && (
              <Button variant="ghost" size="sm" onClick={() => setFounders((c) => c.filter((_, j) => j !== i))} disabled={founders.length === 1}>
                {t("bld.th.remove")}
              </Button>
            )}
          </li>
        ))}
      </ul>
      {canManage && founders.length < 6 && (
        <Button variant="secondary" size="sm" className="w-fit" onClick={() => setFounders((c) => [...c, { name: "", pct: "" }])}>
          {t("bld.eq.add")}
        </Button>
      )}
      <div className="grid gap-3 phone:grid-cols-3">
        <label className="flex flex-col gap-1 text-sm">
          <span className="text-muted">{t("bld.eq.vest")}</span>
          <input inputMode="numeric" value={vest} onChange={(event) => setVest(event.target.value)} disabled={!canManage} className={cn(field, "num")} />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          <span className="text-muted">{t("bld.eq.cliff")}</span>
          <input inputMode="numeric" value={cliff} onChange={(event) => setCliff(event.target.value)} disabled={!canManage} className={cn(field, "num")} />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          <span className="text-muted">{t("bld.eq.start")}</span>
          <input type="date" value={start} onChange={(event) => setStart(event.target.value)} disabled={!canManage} className={cn(field, "num")} />
        </label>
      </div>
      {started && total !== null && (
        <p role="status" className={cn("text-sm", total === 100 ? "text-muted" : "font-semibold text-contradictory")}>
          {t("bld.eq.draftTotal", { total })}
        </p>
      )}
      <ErrorLine id={failed} />
      {canManage && (
        <Button type="submit" disabled={busy} className="w-fit">
          {t("bld.eq.save")}
        </Button>
      )}
    </form>
  );
}

function EquityPanel({ setup, wsId }: { setup: SetupView; wsId: string }) {
  const { t } = useI18n();
  return (
    <Panel title={t("bld.setup.equity")}>
      <div className="flex flex-col gap-5">
        <p className="max-w-2xl text-sm text-muted">{t("bld.eq.sub")}</p>
        <EquityForm key={JSON.stringify(setup.equity.plan)} equity={setup.equity} canManage={setup.canManage} />
        {setup.equity.plan.founders.length > 0 && <EquityTape equity={setup.equity} />}
        {!LIVE && (
          <div className="flex flex-wrap items-center gap-3">
            <p className="text-sm">{t("bld.eq.advisor")}</p>
            <ButtonLink href={`/w/${wsId}/talk?topic=setup`} variant="secondary" size="sm">
              {t("bld.eq.advisor.cta")}
            </ButtonLink>
          </div>
        )}
      </div>
    </Panel>
  );
}

// ---------------------------------------------------------------------------
// Registration and designation
// ---------------------------------------------------------------------------

function MilestoneForm({ kind, milestone, label, canManage }: { kind: MilestoneKind; milestone: Milestone | undefined; label: string; canManage: boolean }) {
  const { t } = useI18n();
  const { workspace } = useWorkspace();
  const [date, setDate] = useState(milestone?.date ?? "");
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<MessageId | null>(null);

  async function save() {
    setBusy(true);
    setFailed(null);
    try {
      await api.recordMilestone(workspace.id, { kind, date });
    } catch (error) {
      setFailed(errorId(error, BLD_ERRORS, "bld.err"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form
      className="flex flex-col gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
    >
      <div className="flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1 text-sm">
          <span className="text-muted">{label}</span>
          <input type="date" value={date} onChange={(event) => setDate(event.target.value)} disabled={!canManage} className={cn(field, "num")} />
        </label>
        {canManage && (
          <Button type="submit" variant="secondary" size="sm" disabled={busy || !date}>
            {t("bld.reg.save")}
          </Button>
        )}
        {milestone && (
          <span className="flex items-center gap-2 pb-2.5 text-sm text-muted">
            <Tag>{t("bld.reg.recorded")}</Tag>
            <DualDate iso={milestone.date} />
          </span>
        )}
      </div>
      <ErrorLine id={failed} />
    </form>
  );
}

/** The prototype's check: no sourced rule, so it never claims a result, and a priced export on demo credits. */
function DesignationDemo({ setup }: { setup: SetupView }) {
  const { t } = useI18n();
  const { workspace } = useWorkspace();
  const { data: estimate } = useQuery("estimate:pdf", () => api.estimateExport("pdf"));
  const [confirming, setConfirming] = useState(false);
  const [failed, setFailed] = useState<MessageId | null>(null);
  const { designation, pack } = setup;

  async function build() {
    setFailed(null);
    try {
      await api.buildDesignationPack(workspace.id);
      setConfirming(false);
    } catch (error) {
      setFailed(errorId(error, BLD_ERRORS, "bld.err"));
    }
  }

  return (
    <>
      <p className="max-w-2xl text-sm text-muted">{t("bld.dz.sub")}</p>
      <div role="status" className="rounded-sheet flex flex-col gap-1 bg-surface p-4 ring-1 ring-line-strong">
        <strong className="font-display text-xl">{t(`bld.dz.result.${designation.result}` as MessageId)}</strong>
        {designation.result === "cannot_tell" && <span className="text-sm">{t("bld.dz.cannot_tell.d", { n: designation.unsourced, total: designation.criteria.length })}</span>}
      </div>
      <ul className="ledger-rule">
        {designation.criteria.map((criterion) => (
          <li key={criterion.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 first:pt-0 last:pb-0">
            <span>{t(`bld.dz.topic.${criterion.id}` as MessageId)}</span>
            <Tag highlight={criterion.status === "not_met"}>{t(`bld.dz.status.${criterion.status}` as MessageId)}</Tag>
          </li>
        ))}
      </ul>
      <div className="flex flex-col gap-3">
        <h3 className="font-display text-lg font-semibold">{t("bld.dz.pack.title")}</h3>
        <p className="max-w-2xl text-sm text-muted">{t("bld.dz.pack.d")}</p>
        {pack ? (
          <div className="flex flex-wrap items-center gap-3">
            <Tag>{t("bld.dz.pack.done")}</Tag>
            <ButtonLink href={`/w/${workspace.id}/documents`} variant="secondary" size="sm">
              {t("bld.dz.pack.open")}
            </ButtonLink>
          </div>
        ) : confirming && estimate ? (
          <CostTicket estimate={{ ...estimate, action: t("bld.dz.pack.cost") }} onConfirm={() => void build()} onCancel={() => setConfirming(false)} confirmLabel={t("bld.dz.pack.make")} />
        ) : (
          setup.canManage && (
            <Button variant="secondary" size="sm" className="w-fit" onClick={() => setConfirming(true)}>
              {t("bld.dz.pack.make")}
            </Button>
          )
        )}
        <ErrorLine id={failed} />
      </div>
    </>
  );
}

function DesignationPanel({ setup }: { setup: SetupView }) {
  const { t } = useI18n();
  const { designation } = setup;
  const at = (kind: MilestoneKind) => setup.milestones.find((m) => m.kind === kind);

  return (
    <Panel title={t("bld.setup.designation")}>
      <div id="designation" className="flex scroll-mt-20 flex-col gap-5">
        {LIVE ? <DesignationLive designation={designation} canManage={setup.canManage} /> : <DesignationDemo setup={setup} />}
        <div className="flex flex-col gap-3">
          <MilestoneForm kind="designation_applied" milestone={at("designation_applied")} label={t("bld.dz.applied")} canManage={setup.canManage} />
          <MilestoneForm kind="designation_decided" milestone={at("designation_decided")} label={t("bld.dz.decided")} canManage={setup.canManage} />
        </div>
        <p className="text-sm text-muted">{t("bld.milestones.note")}</p>
      </div>
    </Panel>
  );
}

// ---------------------------------------------------------------------------
// Screen
// ---------------------------------------------------------------------------

function Section({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  return (
    <section aria-labelledby={`${id}-h`} className="flex flex-col gap-3">
      <h2 id={`${id}-h`} className="font-display text-xl font-semibold">
        {title}
      </h2>
      {children}
    </section>
  );
}

export function SetupScreen() {
  const { t } = useI18n();
  const { workspace } = useWorkspace();
  const { data } = useQuery(`setup:${workspace.id}`, () => api.getSetup(workspace.id));
  const legalId = data?.legal?.id ?? "";
  const launchId = data?.launch?.id ?? "";
  const { data: legal } = useQuery<ArtifactDetail | null>(`artifact:${workspace.id}:${legalId}`, () => (legalId ? api.getArtifact(workspace.id, legalId) : Promise.resolve(null)));
  const { data: launch } = useQuery<ArtifactDetail | null>(`artifact:${workspace.id}:${launchId}`, () => (launchId ? api.getArtifact(workspace.id, launchId) : Promise.resolve(null)));

  if (!data) return <Page eyebrow={workspace.name} title={t("bld.setup.title")}>{null}</Page>;

  return (
    <Page eyebrow={workspace.name} title={t("bld.setup.title")}>
      <p className="max-w-2xl text-muted">{t("bld.setup.sub")}</p>
      <Section id="legal" title={t("bld.setup.legal")}>
        {legal?.kind === "legal" ? (
          <LegalView wsId={workspace.id} artifact={legal} />
        ) : (
          <Panel>
            <EmptyState
              art="clip"
              title={t(LIVE ? "reg.none.title" : "bld.setup.nolegal.title")}
              body={t(LIVE ? "reg.none.d" : "bld.setup.nolegal.body")}
              action={
                LIVE ? (
                  <a href="http://etrade.gov.et" target="_blank" rel="noreferrer" className={buttonClass("secondary")}>
                    {t("reg.portal")}
                  </a>
                ) : (
                  <ButtonLink href={`/w/${workspace.id}/talk?topic=setup`}>{t("bld.setup.nolegal.cta")}</ButtonLink>
                )
              }
            />
          </Panel>
        )}
      </Section>
      <EquityPanel setup={data} wsId={workspace.id} />
      <Section id="register" title={t("bld.setup.register")}>
        <Panel>
          <div className="flex flex-col gap-3">
            <h3 className="font-display text-lg font-semibold">{t("bld.reg.title")}</h3>
            <MilestoneForm kind="registered" milestone={data.milestones.find((m) => m.kind === "registered")} label={t("bld.reg.date")} canManage={data.canManage} />
            <p className="text-sm text-muted">{t("bld.milestones.note")}</p>
          </div>
        </Panel>
      </Section>
      <DesignationPanel setup={data} />
      {launch?.kind === "launch" && (
        <Section id="launch" title={t("bld.setup.launch")}>
          <LaunchView wsId={workspace.id} artifact={launch} />
        </Section>
      )}
    </Page>
  );
}
