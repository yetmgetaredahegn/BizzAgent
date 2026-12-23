"use client";

import { Lock } from "lucide-react";
import { useState } from "react";

import { api, type CriterionOutcome, type ThresholdCriterion, type ValidationRound, type ValidationView, type Verdict } from "@/api";
import { LIVE } from "@/api/mode";
import { useQuery } from "@/api/use-query";
import { DualDate } from "@/components/ds/format-parts";
import { Page, Panel } from "@/components/ds/page";
import { Tag } from "@/components/ds/tag";
import { useWorkspace } from "@/components/shell/workspace-context";
import { Button } from "@/components/ui/button";
import { useI18n, type MessageId } from "@/i18n";
import { cn } from "@/lib/format";
import { MAX_INTERVIEWS, MAX_ROUNDS, validateCriteria } from "@/lib/validation";

import { GuidePanel } from "./guide-panel";
import { IdeaPanel } from "./idea-panel";
import { NotesReader } from "./notes-reader";
import { BLD_ERRORS, errorId, field } from "./parts";

const VERDICT_STYLE: Record<Verdict, string> = {
  go: "bg-established/8 ring-established",
  pivot: "bg-meskel/8 ring-meskel",
  stop: "bg-contradictory/8 ring-contradictory",
  not_enough_evidence: "bg-surface ring-line-strong",
};

function Sentence({ criterion }: { criterion: Pick<ThresholdCriterion, "signal" | "minCount" | "of" | "minBirr"> }) {
  const { t } = useI18n();
  return <>{t(criterion.signal === "problem" ? "bld.th.crit.problem" : "bld.th.crit.pay", { min: criterion.minCount, of: criterion.of, birr: criterion.minBirr ?? 0 })}</>;
}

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
// Pass marks
// ---------------------------------------------------------------------------

interface Row {
  signal: ThresholdCriterion["signal"];
  minCount: string;
  of: string;
  minBirr: string;
}

const STARTER: Row[] = [
  { signal: "problem", minCount: "", of: "", minBirr: "" },
  { signal: "pay", minCount: "", of: "", minBirr: "" },
];

function rowsOf(round: ValidationRound): Row[] {
  if (round.thresholds.criteria.length === 0) return STARTER;
  return round.thresholds.criteria.map((c) => ({ signal: c.signal, minCount: String(c.minCount), of: String(c.of), minBirr: c.minBirr === undefined ? "" : String(c.minBirr) }));
}

function criteriaOf(rows: Row[]): ThresholdCriterion[] {
  return rows.map((r, i) => ({ id: `c${i + 1}`, signal: r.signal, minCount: Number(r.minCount), of: Number(r.of), ...(r.signal === "pay" ? { minBirr: Number(r.minBirr) } : {}) }));
}

function ThresholdsEditor({ round, maxRounds, showRounds }: { round: ValidationRound; maxRounds: number; showRounds: boolean }) {
  const { t } = useI18n();
  const { workspace } = useWorkspace();
  const [rows, setRows] = useState<Row[]>(() => rowsOf(round));
  const [rounds, setRounds] = useState(String(maxRounds));
  const [segment, setSegment] = useState(round.segment);
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<MessageId | null>(null);

  const criteria = criteriaOf(rows);
  const check = validateCriteria(criteria, Number(rounds));
  const problem: MessageId | null = check === "ok" ? null : (`bld.err.${check}` as MessageId);

  function change(index: number, patch: Partial<Row>) {
    setRows((current) => current.map((row, i) => (i === index ? { ...row, ...patch } : row)));
  }

  async function fix() {
    setTried(true);
    if (problem) return;
    setBusy(true);
    setFailed(null);
    try {
      await api.setThresholds(workspace.id, { criteria, maxRounds: Number(rounds), segment });
      await api.confirmThresholds(workspace.id);
    } catch (error) {
      setFailed(errorId(error, BLD_ERRORS, "bld.err"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <label className="flex flex-col gap-1 text-sm">
        <span className="text-muted">{t("bld.round.new.segment")}</span>
        <input value={segment} onChange={(event) => setSegment(event.target.value)} maxLength={120} className={field} />
      </label>
      <p className="text-sm text-muted">{t("bld.th.hint")}</p>
      <ul className="flex flex-col gap-3">
        {rows.map((row, i) => (
          <li key={i} className="rounded-stamp grid grid-cols-2 items-end gap-3 p-3 ring-1 ring-line tablet:grid-cols-[minmax(0,1.6fr)_repeat(3,minmax(0,1fr))_auto]">
            <label className="col-span-2 flex flex-col gap-1 text-sm tablet:col-span-1">
              <span className="text-muted">{t("bld.th.signal")}</span>
              <select
                value={row.signal}
                onChange={(event) => change(i, { signal: event.target.value as Row["signal"] })}
                className={field}
              >
                <option value="problem">{t("bld.th.signal.problem")}</option>
                <option value="pay">{t("bld.th.signal.pay")}</option>
              </select>
            </label>
            <label className="flex flex-col gap-1 text-sm">
              <span className="text-muted">{t("bld.th.min")}</span>
              <input inputMode="numeric" value={row.minCount} placeholder="5" onChange={(event) => change(i, { minCount: event.target.value })} className={cn(field, "num")} />
            </label>
            <label className="flex flex-col gap-1 text-sm">
              <span className="text-muted">{t("bld.th.of")}</span>
              <input inputMode="numeric" value={row.of} placeholder="10" max={MAX_INTERVIEWS} onChange={(event) => change(i, { of: event.target.value })} className={cn(field, "num")} />
            </label>
            {row.signal === "pay" ? (
              <label className="flex flex-col gap-1 text-sm">
                <span className="text-muted">{t("bld.th.birr")}</span>
                <input inputMode="numeric" value={row.minBirr} onChange={(event) => change(i, { minBirr: event.target.value })} className={cn(field, "num")} />
              </label>
            ) : (
              <span className="hidden tablet:block" />
            )}
            <Button variant="ghost" size="sm" onClick={() => setRows((current) => current.filter((_, j) => j !== i))} disabled={rows.length === 1} className="justify-self-start">
              {t("bld.th.remove")}
            </Button>
          </li>
        ))}
      </ul>
      {rows.length < 4 && (
        <Button variant="secondary" size="sm" className="w-fit" onClick={() => setRows((current) => [...current, { signal: "problem", minCount: "", of: "", minBirr: "" }])}>
          {t("bld.th.add")}
        </Button>
      )}
      {showRounds && (
        <label className="flex max-w-xs flex-col gap-1 text-sm">
          <span className="text-muted">{t("bld.th.rounds")}</span>
          <select value={rounds} onChange={(event) => setRounds(event.target.value)} className={field}>
            {Array.from({ length: MAX_ROUNDS }, (_, i) => i + 1).map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
          <span className="text-xs text-muted">{t("bld.th.rounds.hint")}</span>
        </label>
      )}
      <ErrorLine id={tried ? problem : null} />
      <ErrorLine id={failed} />
      <div className="flex flex-wrap items-center gap-3">
        <Button onClick={() => void fix()} disabled={busy}>
          {busy ? t("bld.th.fixing") : t("bld.th.fix")}
        </Button>
        <span className="text-sm text-muted">{t("bld.th.unlocked")}</span>
      </div>
    </div>
  );
}

function Thresholds({ view, round, current }: { view: ValidationView; round: ValidationRound; current: boolean }) {
  const { t } = useI18n();
  const fixed = round.thresholds.confirmedAt;
  if (current && !fixed && view.canManage) {
    return <ThresholdsEditor key={round.n} round={round} maxRounds={view.maxRounds} showRounds={view.rounds.length === 1} />;
  }
  return (
    <div className="flex flex-col gap-3">
      {round.thresholds.criteria.length === 0 ? <p className="text-sm text-muted">{t("bld.round.nosegment")}</p> : null}
      <ul className="flex flex-col gap-1.5">
        {round.thresholds.criteria.map((c) => (
          <li key={c.id} className="flex items-start gap-2">
            <span className="mt-2 size-1.5 shrink-0 rounded-full bg-ink" aria-hidden />
            <Sentence criterion={c} />
          </li>
        ))}
      </ul>
      {fixed && (
        <p className="flex flex-wrap items-center gap-x-2 text-sm text-muted">
          <Lock className="size-4 shrink-0" aria-hidden />
          <span>
            {t("bld.th.fixed")} <DualDate iso={fixed.slice(0, 10)} />
          </span>
          <span>{t("bld.th.locked")}</span>
        </p>
      )}
      {!fixed && !view.canManage && <p className="text-sm text-muted">{t("bld.readonly")}</p>}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Interviews
// ---------------------------------------------------------------------------

function EvidenceForm() {
  const { t } = useI18n();
  const { workspace } = useWorkspace();
  const [who, setWho] = useState("");
  const [problem, setProblem] = useState<"yes" | "no" | "">("");
  const [pay, setPay] = useState("");
  const [note, setNote] = useState("");
  const [logged, setLogged] = useState(0);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<MessageId | null>(null);

  async function submit() {
    setBusy(true);
    setFailed(null);
    try {
      await api.logEvidence(workspace.id, { who, problem: problem === "yes", payBirr: pay.trim() === "" ? null : Number(pay), note });
      setWho("");
      setProblem("");
      setPay("");
      setNote("");
      setLogged((n) => n + 1);
    } catch (error) {
      setFailed(errorId(error, BLD_ERRORS, "bld.err"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      {LIVE && (
        <NotesReader
          // Start empty again after each logged interview.
          key={logged}
          onRead={(reading) => {
            setWho(reading.who);
            setProblem(reading.problem === null ? "" : reading.problem ? "yes" : "no");
            setPay(reading.payBirr === null ? "" : String(reading.payBirr));
            setNote(reading.note);
          }}
        />
      )}
      <form
        className="flex flex-col gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        <label className="flex flex-col gap-1 text-sm">
          <span className="text-muted">{t("bld.ev.who")}</span>
          <input value={who} onChange={(event) => setWho(event.target.value)} placeholder={t("bld.ev.who.ph")} maxLength={80} required className={field} />
        </label>
        <fieldset className="flex flex-col gap-1 text-sm">
          <legend className="mb-1 text-muted">{t("bld.ev.problem")}</legend>
          <div className="flex gap-2">
            {(["yes", "no"] as const).map((value) => (
              <label key={value} className={cn("min-touch rounded-stamp flex cursor-pointer items-center gap-2 px-3 ring-1", problem === value ? "bg-stamp/8 ring-stamp" : "ring-line-strong")}>
                <input type="radio" name="problem" value={value} checked={problem === value} onChange={() => setProblem(value)} className="size-4 accent-stamp" />
                {t(value === "yes" ? "bld.ev.yes" : "bld.ev.no")}
              </label>
            ))}
          </div>
        </fieldset>
        <label className="flex max-w-xs flex-col gap-1 text-sm">
          <span className="text-muted">{t("bld.ev.pay")}</span>
          <input inputMode="numeric" value={pay} onChange={(event) => setPay(event.target.value)} className={cn(field, "num")} aria-describedby="pay-hint" />
          <span id="pay-hint" className="text-xs text-muted">
            {t("bld.ev.pay.hint")}
          </span>
        </label>
        <label className="flex flex-col gap-1 text-sm">
          <span className="text-muted">{t("bld.ev.note")}</span>
          <textarea value={note} onChange={(event) => setNote(event.target.value)} rows={2} maxLength={400} className="rounded-stamp bg-surface p-3 ring-1 ring-line-strong focus-visible:ring-2 focus-visible:ring-stamp" />
        </label>
        <ErrorLine id={failed} />
        <Button type="submit" disabled={busy || !who.trim() || !problem} className="w-fit">
          {t("bld.ev.log")}
        </Button>
      </form>
    </div>
  );
}

function Evidence({ round, canLog, current }: { round: ValidationRound; canLog: boolean; current: boolean }) {
  const { t } = useI18n();
  const decided = round.verdict !== "not_enough_evidence";
  return (
    <div className="flex flex-col gap-4">
      {round.evidence.length === 0 ? (
        <p className="text-sm text-muted">{t("bld.ev.none")}</p>
      ) : (
        <ol className="ledger-rule">
          {round.evidence.map((item, i) => (
            <li key={item.id} className="flex flex-col gap-1 py-2.5 first:pt-0 last:pb-0">
              <span className="flex flex-wrap items-center gap-2">
                <span className="num text-xs text-muted">{t("bld.ev.n", { n: i + 1 })}</span>
                <strong>{item.who}</strong>
                <Tag>{t(item.problem ? "bld.ev.problem.yes" : "bld.ev.problem.no")}</Tag>
                <Tag>{item.payBirr === null ? t("bld.ev.nopay") : t("bld.ev.pays", { birr: item.payBirr })}</Tag>
              </span>
              {item.note && <span className="text-sm">{item.note}</span>}
              <span className="num text-xs text-muted">
                {t("bld.ev.by", { name: item.loggedBy })} · <DualDate iso={item.at.slice(0, 10)} />
              </span>
            </li>
          ))}
        </ol>
      )}
      {current && !round.thresholds.confirmedAt && <p className="text-sm text-muted">{t("bld.ev.need")}</p>}
      {current && round.thresholds.confirmedAt && decided && <p className="text-sm text-muted">{t("bld.ev.closed")}</p>}
      {current && round.thresholds.confirmedAt && !decided && canLog && <EvidenceForm />}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Verdict
// ---------------------------------------------------------------------------

function Outcome({ outcome }: { outcome: CriterionOutcome }) {
  const { t } = useI18n();
  return (
    <li className="flex flex-col gap-1.5 py-3 first:pt-0 last:pb-0">
      <span className="flex flex-wrap items-start justify-between gap-2">
        <span className="min-w-0 flex-1 leading-snug">
          <Sentence criterion={{ signal: outcome.signal, minCount: outcome.needed, of: outcome.of, minBirr: outcome.minBirr }} />
        </span>
        <Tag highlight={outcome.status === "failed"}>{t(`bld.crit.${outcome.status}` as MessageId)}</Tag>
      </span>
      <span
        role="img"
        aria-label={t("bld.crit.progress", { yes: outcome.yes, logged: outcome.logged, needed: outcome.needed, of: outcome.of })}
        className="flex gap-0.5"
      >
        {Array.from({ length: outcome.of }, (_, i) => (
          <span key={i} className={cn("rounded-stamp h-1.5 flex-1", i < outcome.yes ? "bg-established" : i < outcome.logged ? "bg-line-strong" : "bg-line")} />
        ))}
      </span>
      <span className="num text-xs text-muted">{t("bld.crit.progress", { yes: outcome.yes, logged: outcome.logged, needed: outcome.needed, of: outcome.of })}</span>
    </li>
  );
}

function VerdictBlock({ round }: { round: ValidationRound }) {
  const { t } = useI18n();
  const detail = round.verdict === "not_enough_evidence" ? "open" : round.verdict;
  return (
    <div className="flex flex-col gap-4">
      <div role="status" className={cn("rounded-sheet flex flex-col gap-1 p-4 ring-1", VERDICT_STYLE[round.verdict])}>
        <span className="num text-xs tracking-wide text-muted uppercase">{t("bld.verdict.title")}</span>
        <strong className="font-display text-2xl">{t(`bld.verdict.${round.verdict}` as MessageId)}</strong>
        <span className="text-sm">{t(`bld.verdict.${detail}.d` as MessageId)}</span>
      </div>
      {round.outcomes.length > 0 && (
        <ul className="ledger-rule">
          {round.outcomes.map((outcome) => (
            <Outcome key={outcome.id} outcome={outcome} />
          ))}
        </ul>
      )}
      <p className="flex items-start gap-2 text-sm text-muted">
        <Lock className="mt-0.5 size-4 shrink-0" aria-hidden />
        {t("bld.verdict.rules")}
      </p>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Rounds
// ---------------------------------------------------------------------------

function NewRound({ next }: { next: number }) {
  const { t } = useI18n();
  const { workspace } = useWorkspace();
  const [segment, setSegment] = useState("");
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<MessageId | null>(null);

  async function start() {
    setBusy(true);
    setFailed(null);
    try {
      await api.startRound(workspace.id, { segment });
    } catch (error) {
      setFailed(errorId(error, BLD_ERRORS, "bld.err"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Panel title={t("bld.round.new.title")}>
      <form
        className="flex flex-col gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          void start();
        }}
      >
        <p className="text-sm text-muted">{t("bld.round.new.hint")}</p>
        <label className="flex flex-col gap-1 text-sm">
          <span className="text-muted">{t("bld.round.new.segment")}</span>
          <input value={segment} onChange={(event) => setSegment(event.target.value)} maxLength={120} required className={field} />
        </label>
        <ErrorLine id={failed} />
        <Button type="submit" disabled={busy || !segment.trim()} className="w-fit">
          {t("bld.round.new.go", { n: next })}
        </Button>
      </form>
    </Panel>
  );
}

function RoundBody({ view, round, current }: { view: ValidationView; round: ValidationRound; current: boolean }) {
  const { t } = useI18n();
  return (
    <div className="flex flex-col gap-5">
      <Panel title={t("bld.th.title")}>
        <Thresholds view={view} round={round} current={current} />
      </Panel>
      <Panel title={t("bld.ev.title")}>
        <Evidence round={round} canLog={view.canLog} current={current} />
      </Panel>
      {(round.thresholds.confirmedAt || !current) && (
        <Panel title={t("bld.verdict.title")}>
          <VerdictBlock round={round} />
        </Panel>
      )}
    </div>
  );
}

export function ValidateScreen() {
  const { t } = useI18n();
  const { workspace } = useWorkspace();
  const { data } = useQuery(`validation:${workspace.id}`, () => api.getValidation(workspace.id));

  if (!data) return <Page eyebrow={workspace.name} title={t("bld.val.title")}>{null}</Page>;

  const current = data.rounds[data.rounds.length - 1];
  const earlier = data.rounds.slice(0, -1);
  return (
    <Page eyebrow={workspace.name} title={t("bld.val.title")}>
      <p className="max-w-2xl text-muted">{t("bld.val.sub")}</p>
      <IdeaPanel idea={data.idea} canManage={data.canManage} />
      {!data.canManage && <p className="text-sm text-muted">{t("bld.readonly")}</p>}
      {LIVE && <GuidePanel hasIdea={!!data.idea} canManage={data.canManage} />}
      <section aria-labelledby="round-h" className="flex flex-col gap-5">
        <div>
          <h2 id="round-h" className="font-display text-xl font-semibold">
            {t("bld.round.title", { n: current.n, max: data.maxRounds })}
          </h2>
          <p className="text-sm text-muted">{current.segment ? t("bld.round.segment", { segment: current.segment }) : t("bld.round.nosegment")}</p>
        </div>
        <RoundBody view={data} round={current} current />
      </section>
      {data.canStartRound && data.canManage && <NewRound next={current.n + 1} />}
      {earlier.length > 0 && (
        <section aria-labelledby="earlier-h" className="flex flex-col gap-2">
          <h2 id="earlier-h" className="num text-xs tracking-wide text-muted uppercase">
            {t("bld.round.earlier")}
          </h2>
          {earlier.map((round) => (
            <details key={round.n} className="rounded-sheet bg-surface ring-1 ring-line open:shadow-sheet">
              <summary className="flex min-h-12 cursor-pointer list-none flex-wrap items-center justify-between gap-2 px-4 py-3">
                <strong>{t("bld.round.past", { n: round.n, verdict: t(`bld.verdict.${round.verdict}` as MessageId) })}</strong>
                <span className="text-sm text-muted">{round.segment}</span>
              </summary>
              <div className="px-4 pb-4">
                <RoundBody view={data} round={round} current={false} />
              </div>
            </details>
          ))}
        </section>
      )}
    </Page>
  );
}
