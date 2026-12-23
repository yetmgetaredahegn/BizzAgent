"use client";

import { ArrowRight, Lock } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { api, type JourneyStep, type Milestone, type MilestoneKind } from "@/api";
import { LIVE } from "@/api/mode";
import { useQuery } from "@/api/use-query";
import { CalcResultRow } from "@/components/ds/calc-tape";
import { DualDate } from "@/components/ds/format-parts";
import { Page, Panel } from "@/components/ds/page";
import { EmptyState } from "@/components/ds/states";
import { Tag } from "@/components/ds/tag";
import { NextActionList } from "@/components/home/next-actions";
import { StepMarker, StepMeter, StatusTag } from "@/components/missions/mission-parts";
import { useWorkspace } from "@/components/shell/workspace-context";
import { Button, ButtonLink } from "@/components/ui/button";
import { useI18n, useMsg, type MessageId } from "@/i18n";
import { cn } from "@/lib/format";

import { RunwayForm } from "./runway-form";

const MILESTONES: MilestoneKind[] = ["registered", "designation_applied", "designation_decided"];

function Steps({ steps }: { steps: JourneyStep[] }) {
  const { t } = useI18n();
  const msg = useMsg();
  return (
    <ol className="flex flex-col gap-2">
      {steps.map((step, i) => (
        <li key={step.id}>
          <Link
            href={step.href}
            className={cn(
              "rounded-sheet group flex items-center gap-3 p-3.5 ring-1 transition-shadow hover:shadow-sheet",
              step.state === "now" ? "bg-surface ring-2 ring-stamp" : "bg-surface ring-line",
            )}
          >
            <StepMarker task={{ status: step.state === "done" ? "done" : step.state === "now" ? "waiting" : "pending" }} index={i + 1} />
            <span className="min-w-0 flex-1">
              <strong className="block leading-snug">{t(`bld.step.${step.id}` as MessageId)}</strong>
              <span className="block text-sm text-muted">{msg(step.detail)}</span>
            </span>
            <Tag highlight={step.state === "now"}>{t(`bld.state.${step.state}` as MessageId)}</Tag>
            <ArrowRight className="size-4 shrink-0 text-muted transition-transform group-hover:translate-x-0.5" aria-hidden />
            <span className="sr-only">{t("bld.open")}</span>
          </Link>
        </li>
      ))}
    </ol>
  );
}

function Milestones({ milestones, wsId }: { milestones: Milestone[]; wsId: string }) {
  const { t } = useI18n();
  return (
    <Panel title={t("bld.milestones.title")}>
      <ul className="ledger-rule">
        {MILESTONES.map((kind) => {
          const found = milestones.find((m) => m.kind === kind);
          return (
            <li key={kind} className="flex flex-wrap items-center justify-between gap-2 py-2 first:pt-0 last:pb-0 text-sm">
              <span>{t(`bld.ms.${kind}` as MessageId)}</span>
              {found ? <DualDate iso={found.date} className="text-muted" /> : <Tag>{t("bld.milestones.none")}</Tag>}
            </li>
          );
        })}
      </ul>
      <p className="mt-3 text-sm text-muted">{t("bld.milestones.note")}</p>
      <Link href={`/w/${wsId}/setup`} className="mt-2 inline-block text-sm font-semibold text-stamp hover:underline">
        {t("nav.setup")}
      </Link>
    </Panel>
  );
}

export function JourneyScreen() {
  const { t } = useI18n();
  const msg = useMsg();
  const router = useRouter();
  const { workspace } = useWorkspace();
  const { data } = useQuery(`journey:${workspace.id}`, () => api.getJourney(workspace.id));
  const [busy, setBusy] = useState(false);

  async function plan() {
    setBusy(true);
    try {
      const mission = await api.planMission(workspace.id, { template: "start" });
      router.push(`/w/${workspace.id}/missions/${mission.id}`);
    } finally {
      setBusy(false);
    }
  }

  const mission = data?.mission ?? null;
  return (
    <Page eyebrow={workspace.name} title={t("bld.journey.title")}>
      <p className="max-w-2xl text-muted">{t("bld.journey.sub")}</p>
      <div className="grid gap-5 laptop:grid-cols-[minmax(0,1fr)_21rem]">
        <div className="flex min-w-0 flex-col gap-5">
          {data && (
            <>
              <section aria-labelledby="next-h">
                <h2 id="next-h" className="num mb-2 text-xs tracking-wide text-muted uppercase">
                  {t("home.next")}
                </h2>
                <NextActionList actions={data.nextActions} />
              </section>
              <Steps steps={data.steps} />
              {!LIVE && <Panel
                title={t("bld.plan.title")}
                aside={mission && <StatusTag status={mission.status} />}
              >
                {mission ? (
                  <div className="flex flex-col gap-3">
                    <h3 className="font-display text-lg font-semibold">{msg(mission.title)}</h3>
                    <StepMeter mission={mission} />
                    <ol className="ledger-rule">
                      {mission.tasks.map((task, i) => (
                        <li key={task.id} className="flex items-start gap-3 py-2.5 first:pt-0 last:pb-0">
                          <StepMarker task={task} index={i + 1} />
                          <span className="min-w-0 flex-1">
                            <span className="block leading-snug">{t(`mstep.${task.step}` as MessageId)}</span>
                            <span className="flex flex-wrap gap-x-3 text-sm text-muted">
                              {task.due && (
                                <span>
                                  {t("bld.plan.due")} <DualDate iso={task.due} />
                                </span>
                              )}
                              {task.assignee && <span>{t("bld.plan.assignee", { name: task.assignee })}</span>}
                            </span>
                          </span>
                          <span className="num text-xs text-muted">{t(`agent.${task.owner}` as MessageId)}</span>
                        </li>
                      ))}
                    </ol>
                    <ButtonLink href={`/w/${workspace.id}/missions/${mission.id}`} variant="secondary" size="sm" className="w-fit">
                      {t("bld.plan.open")}
                    </ButtonLink>
                  </div>
                ) : (
                  <EmptyState
                    art="checklist"
                    title={t("bld.plan.empty.title")}
                    body={t("bld.plan.empty.body")}
                    action={
                      <Button onClick={() => void plan()} disabled={busy}>
                        {t("bld.plan.make")}
                      </Button>
                    }
                  />
                )}
              </Panel>}
            </>
          )}
        </div>
        <aside className="flex min-w-0 flex-col gap-5">
          {data && (
            <>
              <Panel title={t("bld.runway.title")}>
                <span id="runway" className="scroll-mt-20" />
                {data.runway ? (
                  <div className="flex flex-col gap-3">
                    <CalcResultRow label={t("bld.runway.label")} calc={data.runway} />
                    <p className="flex items-start gap-2 text-sm text-muted">
                      <Lock className="mt-0.5 size-4 shrink-0" aria-hidden />
                      {t("bld.runway.private")}
                    </p>
                  </div>
                ) : (
                  <div className="flex flex-col gap-2">
                    <p className="text-sm text-muted">{t(LIVE ? "rw.none" : "bld.runway.none")}</p>
                    {!LIVE && (
                      <Link href="/me/money" className="text-sm font-semibold text-stamp hover:underline">
                        {t("nav.money")}
                      </Link>
                    )}
                  </div>
                )}
                {LIVE && (
                  <div className="mt-3">
                    <RunwayForm />
                  </div>
                )}
              </Panel>
              <Milestones milestones={data.milestones} wsId={workspace.id} />
            </>
          )}
        </aside>
      </div>
    </Page>
  );
}
