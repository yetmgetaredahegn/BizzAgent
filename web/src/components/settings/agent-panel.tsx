"use client";

import { useState } from "react";

import { live, type Connector } from "@/api/http";
import { useQuery } from "@/api/use-query";
import { ErrorLine, Field } from "@/components/account/parts";
import { agentError, area } from "@/components/builder/parts";
import { DualDate } from "@/components/ds/format-parts";
import { Panel } from "@/components/ds/page";
import { Button } from "@/components/ui/button";
import { useI18n, type MessageId } from "@/i18n";
import { cn } from "@/lib/format";

/** The commands are for a terminal and a settings file, so they are not translated. */
function setups(token: string) {
  const url = `${window.location.origin}/mcp`;
  return {
    "agt.claude": `claude mcp add --transport http bizzagent ${url} --header "Authorization: Bearer ${token}"`,
    "agt.json": JSON.stringify({ mcpServers: { bizzagent: { type: "http", url, headers: { Authorization: `Bearer ${token}` } } } }, null, 2),
  } satisfies Partial<Record<MessageId, string>>;
}

function Setup({ token }: { token: string }) {
  const { t } = useI18n();
  const [copied, setCopied] = useState<string | null>(null);
  return (
    <div className="flex flex-col gap-4">
      <p role="status" className="text-sm font-semibold">
        {t("agt.once")}
      </p>
      {Object.entries(setups(token)).map(([id, text]) => (
        <div key={id} className="flex flex-col gap-2">
          <label className="flex flex-col gap-1 text-sm">
            {t(id as MessageId)}
            <textarea readOnly rows={id === "agt.json" ? 10 : 3} value={text} onFocus={(event) => event.target.select()} className={cn(area, "num text-sm break-all")} />
          </label>
          <Button variant="secondary" size="sm" className="w-fit" onClick={() => void navigator.clipboard.writeText(text).then(() => setCopied(id), () => undefined)}>
            {t(copied === id ? "crew.copied" : "agt.copy")}
            <span className="sr-only">: {t(id as MessageId)}</span>
          </Button>
        </div>
      ))}
    </div>
  );
}

function Row({ item, onError }: { item: Connector; onError: (id: MessageId) => void }) {
  const { t } = useI18n();
  return (
    <li className="flex flex-wrap items-center justify-between gap-2 py-2.5 first:pt-0">
      <span className="min-w-0">
        <strong className="block break-words">{item.name}</strong>
        <span className="block text-sm text-muted">{t(item.canWrite ? "agt.can.add" : "agt.can.read")}</span>
        <span className="block text-sm text-muted">
          {t(item.lastUsedAt ? "agt.used" : "agt.unused")} {item.lastUsedAt && <DualDate iso={item.lastUsedAt} />}
        </span>
        <span className="block text-sm text-muted">
          {t("agt.until")} <DualDate iso={item.expiresAt} />
        </span>
      </span>
      <Button variant="ghost" size="sm" onClick={() => void live.removeConnector(item.id).catch((error) => onError(agentError(error)))}>
        {t("agt.remove")}
        <span className="sr-only">: {item.name}</span>
      </Button>
    </li>
  );
}

/** Settings → AI: use BizzAgent from Claude Code, Cursor or another agent that speaks MCP. */
export function AgentPanel({ ws, canWrite }: { ws: string; canWrite: boolean }) {
  const { t } = useI18n();
  const { data } = useQuery("connectors", () => live.listConnectors());
  const [token, setToken] = useState("");
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<MessageId | null>(null);
  const mine = (data ?? []).filter((item) => item.workspace === ws);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const element = event.currentTarget;
    const form = new FormData(element);
    setBusy(true);
    setFailed(null);
    try {
      const made = await live.addConnector({ workspace: ws, name: String(form.get("name")), canWrite: form.get("add") === "on" });
      setToken(made.token);
      element.reset();
    } catch (error) {
      setFailed(agentError(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Panel title={t("ai.mode.own_agent")}>
      <div className="flex max-w-xl flex-col gap-5">
        <div className="flex flex-col gap-2">
          <p>{t("agt.d")}</p>
          <p className="text-sm text-muted">{t("agt.limits")}</p>
          <p className="text-sm text-muted">{t("agt.apps")}</p>
        </div>
        {mine.length > 0 && (
          <ul className="ledger-rule">
            {mine.map((item) => (
              <Row key={item.id} item={item} onError={setFailed} />
            ))}
          </ul>
        )}
        {token && <Setup token={token} />}
        <form onSubmit={submit} className="flex flex-col gap-4">
          <Field label={t("agt.name")} hint={t("agt.name.hint")} name="name" maxLength={60} required />
          {canWrite && (
            <label className="flex min-h-11 items-center gap-2 text-sm">
              <input type="checkbox" name="add" className="size-5" />
              {t("agt.add")}
            </label>
          )}
          <ErrorLine id={failed} />
          <Button type="submit" size="sm" disabled={busy} className="w-fit">
            {t("agt.go")}
          </Button>
        </form>
      </div>
    </Panel>
  );
}
