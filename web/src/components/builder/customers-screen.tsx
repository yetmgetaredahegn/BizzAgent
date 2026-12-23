"use client";

import { useState } from "react";

import { LEAD_STATUSES, live, type CustomerBoard, type Lead, type LeadStatus } from "@/api/http";
import { useQuery } from "@/api/use-query";
import { ErrorLine, Field } from "@/components/account/parts";
import { DualDate } from "@/components/ds/format-parts";
import { Page, Panel } from "@/components/ds/page";
import { Tag } from "@/components/ds/tag";
import { useWorkspace } from "@/components/shell/workspace-context";
import { Button, ButtonLink } from "@/components/ui/button";
import { useI18n, type MessageId } from "@/i18n";

import { agentError, area, field } from "./parts";

function AddPerson() {
  const { t } = useI18n();
  const { workspace } = useWorkspace();
  const [who, setWho] = useState("");
  const [place, setPlace] = useState("");
  const [why, setWhy] = useState("");
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<MessageId | null>(null);

  async function add(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setFailed(null);
    try {
      await live.addLead(workspace.id, { who, place, why });
      setWho("");
      setPlace("");
      setWhy("");
    } catch (error) {
      setFailed(agentError(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Panel title={t("cu.add.title")}>
      <form onSubmit={add} className="flex flex-col gap-3">
        <div className="grid gap-3 tablet:grid-cols-2">
          <Field label={t("cu.who")} placeholder={t("cu.who.ph")} value={who} onChange={(event) => setWho(event.target.value)} maxLength={80} required />
          <Field label={t("cu.place")} placeholder={t("cu.place.ph")} value={place} onChange={(event) => setPlace(event.target.value)} maxLength={80} />
        </div>
        <Field label={t("cu.why")} hint={t("cu.why.hint")} value={why} onChange={(event) => setWhy(event.target.value)} maxLength={300} />
        <ErrorLine id={failed} />
        <Button type="submit" size="sm" className="w-fit" disabled={busy || !who.trim()}>
          {t("cu.add.go")}
        </Button>
      </form>
    </Panel>
  );
}

function Composer({ lead, board, onDone }: { lead: Lead; board: CustomerBoard; onDone: () => void }) {
  const { t, lang } = useI18n();
  const { me, workspace } = useWorkspace();
  const { data: idea } = useQuery(`idea:${workspace.id}`, () => live.getIdea(workspace.id));
  const [text, setText] = useState("");
  const [busy, setBusy] = useState<"draft" | "sent" | null>(null);
  const [copied, setCopied] = useState(false);
  const [failed, setFailed] = useState<MessageId | null>(null);
  const template: MessageId = lead.status === "contacted" ? "cu.t.remind" : board.goal === "sell" ? "cu.t.sell" : "cu.t.learn";

  async function run(kind: "draft" | "sent", action: () => Promise<void>) {
    setBusy(kind);
    setFailed(null);
    try {
      await action();
    } catch (error) {
      setFailed(agentError(error));
    } finally {
      setBusy(null);
    }
  }

  function write(value: string) {
    setText(value);
    setCopied(false);
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-2">
        <Button variant="secondary" size="sm" onClick={() => write(t(template, { me: me.name, idea: idea ?? "" }))}>
          {t("cu.template")}
        </Button>
        {board.aiReady ? (
          <Button variant="secondary" size="sm" disabled={busy !== null} onClick={() => void run("draft", async () => write((await live.draftMessage(workspace.id, lead.id, lang)).message))}>
            {t(busy === "draft" ? "cu.ai.going" : "cu.ai")}
          </Button>
        ) : (
          <ButtonLink href="/me/settings/ai" variant="ghost" size="sm">
            {t("aix.connect")}
          </ButtonLink>
        )}
      </div>
      <label className="flex flex-col gap-1 text-sm">
        <span className="font-semibold">{t("cu.message")}</span>
        <textarea value={text} onChange={(event) => write(event.target.value)} rows={7} maxLength={2000} className={area} />
      </label>
      <ErrorLine id={failed} />
      <div className="flex flex-wrap gap-2">
        <Button size="sm" disabled={!text.trim()} onClick={() => void navigator.clipboard.writeText(text).then(() => setCopied(true), () => undefined)}>
          {t(copied ? "cu.copied" : "cu.copy")}
        </Button>
        <Button
          variant="secondary"
          size="sm"
          disabled={!text.trim() || busy !== null}
          onClick={() =>
            void run("sent", async () => {
              await live.markSent(workspace.id, lead.id, text);
              onDone();
            })
          }
        >
          {t("cu.sent")}
        </Button>
        <Button variant="ghost" size="sm" onClick={onDone}>
          {t("action.cancel")}
        </Button>
      </div>
    </div>
  );
}

function Person({ lead, board }: { lead: Lead; board: CustomerBoard }) {
  const { t } = useI18n();
  const { workspace } = useWorkspace();
  const [writing, setWriting] = useState(false);
  const [failed, setFailed] = useState<MessageId | null>(null);
  const canWrite = lead.status === "new" || (lead.status === "contacted" && (lead.followUpOn !== null || lead.sentCount === 0));

  const run = (action: Promise<unknown>) => {
    setFailed(null);
    action.catch((error) => setFailed(agentError(error)));
  };

  return (
    <li className="flex flex-col gap-3 py-4 first:pt-0 last:pb-0">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1 basis-60">
          <h3 className="font-semibold break-words">{lead.who}</h3>
          {(lead.place || lead.why) && <p className="text-sm break-words text-muted">{[lead.place, lead.why].filter(Boolean).join(" · ")}</p>}
          <p className="mt-1 flex flex-wrap items-center gap-2 text-sm text-muted">
            {lead.sentCount > 0 && <span className="num">{t("cu.sent.n", { n: lead.sentCount })}</span>}
            {lead.followUpDue && <Tag highlight>{t("cu.due")}</Tag>}
            {lead.followUpOn && !lead.followUpDue && (
              <span>
                {t("cu.next")} <DualDate iso={lead.followUpOn} />
              </span>
            )}
            {lead.status === "contacted" && lead.sentCount > 2 && <span>{t("cu.waited")}</span>}
          </p>
        </div>
        {board.canEdit ? (
          <label className="flex flex-col gap-1 text-sm">
            <span className="text-muted">
              {t("cu.status")}
              <span className="sr-only">: {lead.who}</span>
            </span>
            <select value={lead.status} onChange={(event) => run(live.setLeadStatus(workspace.id, lead.id, event.target.value as LeadStatus))} className={field}>
              {LEAD_STATUSES.map((status) => (
                <option key={status} value={status}>
                  {t(`cu.status.${status}`)}
                </option>
              ))}
            </select>
          </label>
        ) : (
          <Tag>{t(`cu.status.${lead.status}`)}</Tag>
        )}
      </div>
      <ErrorLine id={failed} />
      {board.canEdit &&
        (writing ? (
          <Composer lead={lead} board={board} onDone={() => setWriting(false)} />
        ) : (
          <div className="flex flex-wrap gap-2">
            {canWrite && (
              <Button variant="secondary" size="sm" onClick={() => setWriting(true)}>
                {t(lead.status === "contacted" ? "cu.remind" : "cu.write")}
                <span className="sr-only">: {lead.who}</span>
              </Button>
            )}
            <Button variant="ghost" size="sm" onClick={() => run(live.removeLead(workspace.id, lead.id))}>
              {t("cu.remove")}
              <span className="sr-only">: {lead.who}</span>
            </Button>
          </div>
        ))}
    </li>
  );
}

/** Who to talk or sell to, what to say and when to remind them. The builder sends everything. */
export function CustomersScreen() {
  const { t } = useI18n();
  const { workspace } = useWorkspace();
  const { data } = useQuery(`customers:${workspace.id}`, () => live.getCustomers(workspace.id));
  return (
    <Page eyebrow={workspace.name} title={t("cu.title")}>
      {data && (
        <>
          <div className="flex max-w-2xl flex-col gap-1">
            <p>{t(`cu.sub.${data.goal}`)}</p>
            <p className="text-sm text-muted">{t("cu.send.you")}</p>
          </div>
          <Panel title={t("cu.list")}>
            {data.leads.length === 0 ? (
              <p className="text-muted">{t("cu.empty")}</p>
            ) : (
              <ul className="ledger-rule">
                {data.leads.map((lead) => (
                  <Person key={lead.id} lead={lead} board={data} />
                ))}
              </ul>
            )}
          </Panel>
          {data.canEdit && <AddPerson />}
        </>
      )}
    </Page>
  );
}
