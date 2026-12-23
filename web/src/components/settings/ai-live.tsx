"use client";

import { useState } from "react";

import { AI_PROVIDERS, api, type AiProvider } from "@/api";
import { live, type LiveAi } from "@/api/http";
import { useQuery } from "@/api/use-query";
import { ErrorLine, Field } from "@/components/account/parts";
import { agentError, field } from "@/components/builder/parts";
import { Panel } from "@/components/ds/page";
import { Tag } from "@/components/ds/tag";
import { Button } from "@/components/ui/button";
import { useI18n, type MessageId } from "@/i18n";
import type { Lang } from "@/lib/types";

import { AgentPanel } from "./agent-panel";

function Connected({ ws, ai }: { ws: string; ai: LiveAi }) {
  const { t } = useI18n();
  const [failed, setFailed] = useState<MessageId | null>(null);
  const saved = ai.credential;
  if (!saved) return <p>{t("aix.none")}</p>;
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <p className="flex min-w-0 flex-col">
          <strong className="break-words">{saved.model}</strong>
          <span className="text-sm text-muted">{t("ai.key.saved", { provider: t(`ai.provider.${saved.provider}`), last4: saved.last4 })}</span>
          {saved.baseUrl && <span className="num text-sm break-all text-muted">{saved.baseUrl}</span>}
        </p>
        <Tag highlight={saved.status === "rejected"}>{t(`ai.key.status.${saved.status}`)}</Tag>
      </div>
      <dl className="flex flex-wrap items-center gap-2 text-sm">
        <dt>{t("aix.understands")}</dt>
        {(["en", "am", "om"] as Lang[]).map((lang) => (
          <dd key={lang}>
            <Tag highlight={saved.understands[lang] === "fail"}>
              {t(`ai.check.lang.${lang}`)}: {t(`ai.grade.${saved.understands[lang]}`)}
            </Tag>
          </dd>
        ))}
      </dl>
      <p className="text-sm text-muted">{t("aix.understands.d")}</p>
      <ErrorLine id={failed} />
      {ai.canManage && (
        <Button variant="danger" size="sm" className="w-fit" onClick={() => void live.removeAi(ws).catch((error) => setFailed(agentError(error)))}>
          {t("ai.key.remove")}
        </Button>
      )}
    </div>
  );
}

function ConnectForm({ ws, onDone }: { ws: string; onDone: () => void }) {
  const { t } = useI18n();
  const [provider, setProvider] = useState<AiProvider>("anthropic");
  const [apiKey, setApiKey] = useState("");
  const [baseUrl, setBaseUrl] = useState("");
  const [models, setModels] = useState<string[] | null>(null);
  const [model, setModel] = useState("");
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<MessageId | null>(null);
  const input = { provider, apiKey, ...(provider === "compatible" ? { baseUrl } : {}) };

  /** The list belongs to one key, so any change to the key asks again. */
  function reset() {
    setModels(null);
    setModel("");
    setFailed(null);
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setFailed(null);
    try {
      if (models === null) {
        const found = await live.listModels(ws, input);
        setModels(found.models);
        setModel(found.suggested ?? "");
      } else {
        await live.saveAi(ws, { ...input, model });
        setApiKey("");
        onDone();
      }
    } catch (error) {
      setFailed(agentError(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} autoComplete="off" className="flex max-w-xl flex-col gap-4">
      <label className="flex flex-col gap-1 text-sm">
        <span className="font-semibold">{t("ai.key.provider")}</span>
        <select
          value={provider}
          onChange={(event) => {
            setProvider(event.target.value as AiProvider);
            reset();
          }}
          className={field}
        >
          {AI_PROVIDERS.map((id) => (
            <option key={id} value={id}>
              {t(`ai.provider.${id}`)}
            </option>
          ))}
        </select>
      </label>
      {provider === "compatible" && (
        <Field
          label={t("ai.key.url")}
          type="url"
          placeholder={t("ai.key.url.ph")}
          value={baseUrl}
          onChange={(event) => {
            setBaseUrl(event.target.value);
            reset();
          }}
          required
          className="num"
        />
      )}
      <Field
        label={t("ai.key.field")}
        hint={t("ai.key.never")}
        type="password"
        autoComplete="off"
        spellCheck={false}
        value={apiKey}
        onChange={(event) => {
          setApiKey(event.target.value);
          reset();
        }}
        minLength={8}
        maxLength={500}
        required
        className="num"
      />
      {models !== null && (
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-semibold">{t("aix.model")}</span>
          <select value={model} onChange={(event) => setModel(event.target.value)} required className={field}>
            <option value="" disabled>
              {t("aix.model.pick")}
            </option>
            {models.map((id) => (
              <option key={id} value={id}>
                {id}
              </option>
            ))}
          </select>
        </label>
      )}
      <p className="text-sm text-muted">{t("ai.key.consent", { provider: t(`ai.provider.${provider}`) })}</p>
      <ErrorLine id={failed} />
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" size="sm" disabled={busy || !apiKey.trim() || (models !== null && !model)}>
          {t(models === null ? "aix.list" : "aix.save")}
        </Button>
        <span role="status" className="text-sm text-muted">
          {busy && t(models === null ? "aix.listing" : "aix.saving")}
        </span>
      </div>
    </form>
  );
}

function AiPanel({ ws }: { ws: string }) {
  const { t } = useI18n();
  const { data: ai } = useQuery(`ai:${ws}`, () => live.getAi(ws));
  const [replacing, setReplacing] = useState(false);
  if (!ai) return null;
  const showForm = ai.canManage && (!ai.credential || replacing);
  return (
    <Panel title={t("ai.mode.own_key")}>
      <div className="flex flex-col gap-5">
        <Connected ws={ws} ai={ai} />
        {!ai.canManage && <p className="text-sm text-muted">{t("aix.member")}</p>}
        {showForm && <ConnectForm ws={ws} onDone={() => setReplacing(false)} />}
        {ai.canManage && ai.credential && !replacing && (
          <Button variant="secondary" size="sm" className="w-fit" onClick={() => setReplacing(true)}>
            {t("aix.replace")}
          </Button>
        )}
      </div>
    </Panel>
  );
}

/** Settings → AI in the product: connect your own key, one per workspace. */
export function AiLive() {
  const { t } = useI18n();
  const { data: me } = useQuery("me", () => api.me());
  const [picked, setPicked] = useState("");
  const workspaces = me?.workspaces ?? [];
  const ws = picked || workspaces[0]?.id || "";
  return (
    <div className="flex flex-col gap-5">
      <div className="flex max-w-2xl flex-col gap-2">
        <p>{t("aix.sub")}</p>
        <p className="text-sm text-muted">{t("aix.rules")}</p>
        <p className="text-sm text-muted">{t("aix.pay")}</p>
      </div>
      {workspaces.length > 1 && (
        <label className="flex max-w-sm flex-col gap-1 text-sm">
          <span className="font-semibold">{t("ai.ws")}</span>
          <select value={ws} onChange={(event) => setPicked(event.target.value)} className={field}>
            {workspaces.map((w) => (
              <option key={w.id} value={w.id}>
                {w.name}
              </option>
            ))}
          </select>
        </label>
      )}
      {ws && <AiPanel key={ws} ws={ws} />}
      {ws && <AgentPanel key={`agent:${ws}`} ws={ws} canWrite={workspaces.find((w) => w.id === ws)?.role !== "viewer"} />}
    </div>
  );
}
