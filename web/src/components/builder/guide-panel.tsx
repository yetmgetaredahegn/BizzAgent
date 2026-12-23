"use client";

import { useState } from "react";

import { live } from "@/api/http";
import { useQuery } from "@/api/use-query";
import { ErrorLine } from "@/components/account/parts";
import { Panel } from "@/components/ds/page";
import { useWorkspace } from "@/components/shell/workspace-context";
import { Button, ButtonLink } from "@/components/ui/button";
import { useI18n, type MessageId } from "@/i18n";

import { agentError } from "./parts";

const BASIC = ["gd.q1", "gd.q2", "gd.q3", "gd.q4", "gd.q5"] as const;

function Questions({ items }: { items: string[] }) {
  return (
    <ol className="flex list-decimal flex-col gap-1.5 pl-5">
      {items.map((question, i) => (
        <li key={i}>{question}</li>
      ))}
    </ol>
  );
}

/** What to ask in an interview: a fixed set of good questions, or a guide drafted for this idea by the builder's own model. */
export function GuidePanel({ hasIdea, canManage }: { hasIdea: boolean; canManage: boolean }) {
  const { t, lang } = useI18n();
  const { workspace } = useWorkspace();
  const { data } = useQuery(`guide:${workspace.id}`, () => live.getGuide(workspace.id));
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<MessageId | null>(null);
  if (!data) return null;
  const { guide, ready } = data;

  async function write() {
    setBusy(true);
    setFailed(null);
    try {
      await live.writeGuide(workspace.id, lang);
    } catch (error) {
      setFailed(agentError(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Panel title={t("gd.title")}>
      <div className="flex flex-col gap-4">
        <p className="max-w-2xl text-sm text-muted">{t("gd.intro")}</p>
        {guide ? (
          <>
            {guide.outdated && (
              <p role="status" className="rounded-stamp bg-meskel/8 p-3 text-sm ring-1 ring-meskel">
                {t("gd.old")}
              </p>
            )}
            <dl className="grid gap-3 tablet:grid-cols-2">
              <div>
                <dt className="text-sm text-muted">{t("gd.customer")}</dt>
                <dd>{guide.customer}</dd>
              </div>
              <div>
                <dt className="text-sm text-muted">{t("gd.problem")}</dt>
                <dd>{guide.problem}</dd>
              </div>
            </dl>
            <div className="flex flex-col gap-1.5">
              <h3 className="text-sm text-muted">{t("gd.beliefs")}</h3>
              <ol className="ledger-rule">
                {guide.assumptions.map((item, i) => (
                  <li key={i} className="flex flex-col gap-0.5 py-2 first:pt-0 last:pb-0">
                    <strong>{item.belief}</strong>
                    <span className="text-sm">
                      <span className="text-muted">{t("gd.wrong")}</span> {item.wrongIf}
                    </span>
                  </li>
                ))}
              </ol>
            </div>
            <div className="flex flex-col gap-1.5">
              <h3 className="text-sm text-muted">{t("gd.questions")}</h3>
              <Questions items={guide.questions} />
            </div>
            <p className="text-xs break-words text-muted">{t("gd.by", { model: guide.model })}</p>
          </>
        ) : (
          <Questions items={BASIC.map((id) => t(id))} />
        )}
        <ErrorLine id={failed} />
        {canManage &&
          (ready ? (
            <div className="flex flex-wrap items-center gap-3">
              <Button variant="secondary" size="sm" onClick={() => void write()} disabled={busy || !hasIdea}>
                {t(guide ? "gd.again" : "gd.write")}
              </Button>
              <span role="status" className="text-sm text-muted">
                {busy && t("gd.writing")}
              </span>
            </div>
          ) : (
            <ButtonLink href="/me/settings/ai" variant="ghost" size="sm" className="w-fit">
              {t("aix.connect")}
            </ButtonLink>
          ))}
      </div>
    </Panel>
  );
}
