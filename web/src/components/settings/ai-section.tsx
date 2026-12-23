"use client";

import { useState } from "react";

import { AI_MODES, AI_PROVIDERS, api, type AiMode, type AiProvider, type AiSettings, type CheckGrade, type Device, type ModelCheck, type PairingCode } from "@/api";
import { useQuery } from "@/api/use-query";
import { AI_ERRORS, errorId, field } from "@/components/builder/parts";
import { DualDate } from "@/components/ds/format-parts";
import { Panel } from "@/components/ds/page";
import { Tag } from "@/components/ds/tag";
import { Button, ButtonLink } from "@/components/ui/button";
import { useI18n, type MessageId } from "@/i18n";
import { MODE_FACTS } from "@/lib/ai-mode";
import { cn } from "@/lib/format";
import type { Lang } from "@/lib/types";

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
// Model check
// ---------------------------------------------------------------------------

const GRADE_OK = new Set(["pass", "strong"]);

function Grade({ grade }: { grade: CheckGrade | "pass" | "fail" | ModelCheck["vision"] }) {
  const { t } = useI18n();
  return <Tag highlight={!GRADE_OK.has(grade) && grade !== "not_assigned"}>{t(`ai.grade.${grade}` as MessageId)}</Tag>;
}

function CheckCard({ settings, onAgain, busy }: { settings: AiSettings; onAgain: () => void; busy: boolean }) {
  const { t } = useI18n();
  const check = settings.modelCheck;
  return (
    <Panel title={t("ai.check.title")}>
      <div className="flex flex-col gap-3">
        <p className="max-w-2xl text-sm text-muted">{t("ai.check.sub")}</p>
        {!check ? (
          <p className="text-sm">{t("ai.check.none")}</p>
        ) : (
          <>
            <ul className="ledger-rule">
              <li className="flex items-center justify-between gap-3 py-2 first:pt-0">
                <span>{t("ai.check.json")}</span>
                <Grade grade={check.json} />
              </li>
              <li className="flex items-center justify-between gap-3 py-2">
                <span>{t("ai.check.tools")}</span>
                <Grade grade={check.tools} />
              </li>
              {(["en", "am", "om"] as Lang[]).map((lang) => (
                <li key={lang} className="flex items-center justify-between gap-3 py-2">
                  <span>{t(`ai.check.lang.${lang}` as MessageId)}</span>
                  <Grade grade={check.lang[lang]} />
                </li>
              ))}
              <li className="flex items-center justify-between gap-3 py-2 last:pb-0">
                <span>{t("ai.check.vision")}</span>
                <Grade grade={check.vision} />
              </li>
            </ul>
            <p role="status" className="font-semibold">
              {t(check.recommended ? "ai.check.recommended" : "ai.check.notRecommended")}
            </p>
            {Object.values(check.lang).some((g) => g !== "strong") && <p className="text-sm text-muted">{t("ai.check.weakLang")}</p>}
            <p className="num text-xs text-muted">
              {t("ai.check.at")} <DualDate iso={check.checkedAt.slice(0, 10)} />
            </p>
          </>
        )}
        <p className="text-xs text-muted">{t("ai.check.demo")}</p>
        {settings.canManage && check && (
          <Button variant="secondary" size="sm" className="w-fit" onClick={onAgain} disabled={busy}>
            {t("ai.check.again")}
          </Button>
        )}
      </div>
    </Panel>
  );
}

// ---------------------------------------------------------------------------
// Your key
// ---------------------------------------------------------------------------

function KeyPanel({ wsId, settings }: { wsId: string; settings: AiSettings }) {
  const { t } = useI18n();
  const [provider, setProvider] = useState<AiProvider>("anthropic");
  const [apiKey, setApiKey] = useState("");
  const [baseUrl, setBaseUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<MessageId | null>(null);
  const saved = settings.credential;

  async function save() {
    setBusy(true);
    setFailed(null);
    try {
      await api.saveCredential(wsId, { provider, apiKey, baseUrl: provider === "compatible" ? baseUrl : undefined });
      // The key is not kept anywhere in the page once it has been sent.
      setApiKey("");
    } catch (error) {
      setFailed(errorId(error, AI_ERRORS, "ai.err"));
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    setFailed(null);
    try {
      await api.removeCredential(wsId);
    } catch (error) {
      setFailed(errorId(error, AI_ERRORS, "ai.err"));
    }
  }

  return (
    <Panel title={t("ai.mode.own_key")}>
      <div className="flex flex-col gap-4">
        {saved && (
          <div className="rounded-stamp flex flex-wrap items-center justify-between gap-3 bg-stamp/8 p-3 ring-1 ring-stamp">
            <span className="flex flex-col gap-0.5 text-sm">
              <strong>{t("ai.key.saved", { provider: t(`ai.provider.${saved.provider}` as MessageId), last4: saved.last4 })}</strong>
              {saved.baseUrl && <span className="num break-all text-muted">{saved.baseUrl}</span>}
            </span>
            <span className="flex items-center gap-2">
              <Tag highlight={saved.status === "rejected"}>{t(`ai.key.status.${saved.status}` as MessageId)}</Tag>
              {settings.canManage && (
                <Button variant="danger" size="sm" onClick={() => void remove()}>
                  {t("ai.key.remove")}
                </Button>
              )}
            </span>
          </div>
        )}
        {settings.canManage && (
          <form
            className="flex flex-col gap-3"
            autoComplete="off"
            onSubmit={(event) => {
              event.preventDefault();
              void save();
            }}
          >
            <label className="flex max-w-sm flex-col gap-1 text-sm">
              <span className="text-muted">{t("ai.key.provider")}</span>
              <select value={provider} onChange={(event) => setProvider(event.target.value as AiProvider)} className={field}>
                {AI_PROVIDERS.map((id) => (
                  <option key={id} value={id}>
                    {t(`ai.provider.${id}` as MessageId)}
                  </option>
                ))}
              </select>
            </label>
            {provider === "compatible" && (
              <label className="flex max-w-xl flex-col gap-1 text-sm">
                <span className="text-muted">{t("ai.key.url")}</span>
                <input type="url" value={baseUrl} onChange={(event) => setBaseUrl(event.target.value)} placeholder={t("ai.key.url.ph")} className={cn(field, "num")} />
              </label>
            )}
            <label className="flex max-w-xl flex-col gap-1 text-sm">
              <span className="text-muted">{t("ai.key.field")}</span>
              <input type="password" autoComplete="off" spellCheck={false} value={apiKey} onChange={(event) => setApiKey(event.target.value)} className={cn(field, "num")} />
            </label>
            <p className="max-w-2xl text-sm text-muted">{t("ai.key.never")}</p>
            <p className="max-w-2xl text-sm text-muted">{t("ai.key.consent", { provider: t(`ai.provider.${provider}` as MessageId) })}</p>
            <ErrorLine id={failed} />
            <Button type="submit" disabled={busy || !apiKey.trim()} className="w-fit">
              {busy ? t("ai.key.saving") : t("ai.key.save")}
            </Button>
          </form>
        )}
      </div>
    </Panel>
  );
}

// ---------------------------------------------------------------------------
// Your computer
// ---------------------------------------------------------------------------

function DevicePanel({ wsId, settings }: { wsId: string; settings: AiSettings }) {
  const { t } = useI18n();
  const { data: devices } = useQuery("devices", () => api.listDevices());
  const [pairing, setPairing] = useState<PairingCode | null>(null);
  const [failed, setFailed] = useState<MessageId | null>(null);

  async function run(action: () => Promise<unknown>) {
    setFailed(null);
    try {
      await action();
    } catch (error) {
      setFailed(errorId(error, AI_ERRORS, "ai.err"));
    }
  }

  const using = settings.mode === "device" ? settings.deviceId : null;
  return (
    <Panel title={t("ai.dev.title")}>
      <div className="flex flex-col gap-4">
        <p className="max-w-2xl text-sm">{t("ai.dev.privacy")}</p>
        <p className="max-w-2xl text-sm text-muted">{t("ai.dev.pause")}</p>
        {settings.mode === "device" && !settings.deviceId && (
          <p role="status" className="rounded-stamp bg-meskel/8 p-3 text-sm ring-1 ring-meskel">
            {t("ai.dev.unpaired")}
          </p>
        )}
        {devices && devices.length === 0 ? (
          <p className="text-sm text-muted">{t("ai.dev.none")}</p>
        ) : (
          <ul className="ledger-rule">
            {(devices ?? []).map((device: Device) => (
              <li key={device.id} className="flex flex-col gap-2 py-3 first:pt-0 last:pb-0">
                <span className="flex flex-wrap items-center gap-2">
                  <strong>{device.name}</strong>
                  <Tag highlight={!device.online}>{t(device.online ? "ai.dev.online" : "ai.dev.offline")}</Tag>
                  {using === device.id && <Tag>{t("ai.dev.using")}</Tag>}
                </span>
                <span className="num text-xs break-all text-muted">{t("ai.dev.endpoint", { endpoint: device.endpoint })}</span>
                <span className="num text-xs text-muted">{t("ai.dev.models", { models: device.models.join(", ") })}</span>
                {settings.canManage && (
                  <span className="flex flex-wrap gap-2">
                    {using !== device.id && (
                      <Button size="sm" onClick={() => void run(() => api.setAiMode(wsId, "device", device.id))}>
                        {t("ai.dev.use")}
                      </Button>
                    )}
                    <Button size="sm" variant="ghost" onClick={() => void run(() => api.simulateDeviceOnline(device.id, !device.online))}>
                      {t(device.online ? "ai.dev.goOffline" : "ai.dev.goOnline")}
                    </Button>
                    <Button size="sm" variant="danger" onClick={() => void run(() => api.revokeDevice(device.id))}>
                      {t("ai.dev.revoke")}
                    </Button>
                  </span>
                )}
              </li>
            ))}
          </ul>
        )}
        {pairing && (
          <div role="status" className="rounded-stamp flex flex-col gap-1 bg-copy-yellow p-3 text-ink">
            <p className="num text-lg font-semibold">{t("ai.dev.code", { code: pairing.code })}</p>
            <p className="text-sm">{t("ai.dev.code.d")}</p>
            <Button
              size="sm"
              variant="secondary"
              className="mt-1 w-fit"
              onClick={() =>
                void run(async () => {
                  await api.simulatePairing(pairing.code);
                  setPairing(null);
                })
              }
            >
              {t("ai.dev.simulate")}
            </Button>
          </div>
        )}
        <ErrorLine id={failed} />
        <Button variant="secondary" size="sm" className="w-fit" onClick={() => void run(async () => setPairing(await api.createPairingCode()))}>
          {t("ai.dev.pair")}
        </Button>
      </div>
    </Panel>
  );
}

// ---------------------------------------------------------------------------
// The panel for one workspace
// ---------------------------------------------------------------------------

function ModeCard({ mode, active, shown, disabled, onPick }: { mode: AiMode; active: boolean; shown: boolean; disabled: boolean; onPick: () => void }) {
  const { t } = useI18n();
  const facts = MODE_FACTS[mode];
  return (
    <label
      className={cn(
        "rounded-sheet flex cursor-pointer gap-3 bg-surface p-4 ring-1 transition-shadow hover:shadow-sheet",
        shown ? "ring-2 ring-stamp" : "ring-line",
        disabled && "cursor-default opacity-80 hover:shadow-none",
      )}
    >
      <input type="radio" name="ai-mode" value={mode} checked={shown} disabled={disabled} onChange={onPick} className="mt-1 size-5 shrink-0 accent-stamp" />
      <span className="flex min-w-0 flex-col gap-1.5">
        <span className="flex flex-wrap items-center gap-2">
          <strong className="leading-snug">{t(`ai.mode.${mode}` as MessageId)}</strong>
          {active && <Tag highlight>{t("ai.dev.using")}</Tag>}
          {facts.beta && <Tag>{t("ai.badge.beta")}</Tag>}
        </span>
        <span className="text-sm text-muted">{t(`ai.mode.${mode}.d` as MessageId)}</span>
        {mode !== "own_agent" && <Tag className="mt-0.5">{t(facts.runsWhenDeviceOff ? "ai.badge.runs" : "ai.badge.pauses")}</Tag>}
      </span>
    </label>
  );
}

function AiPanel({ wsId }: { wsId: string }) {
  const { t } = useI18n();
  const { data: settings } = useQuery(`ai:${wsId}`, () => api.getAiSettings(wsId));
  const [shown, setShown] = useState<AiMode | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<MessageId | null>(null);

  if (!settings) return null;
  const view = shown ?? settings.mode;

  async function pick(mode: AiMode) {
    setShown(mode);
    setFailed(null);
    // Managed and your own agent need nothing more. A saved key can be switched back to at once.
    const ready = mode === "managed" || mode === "own_agent" || (mode === "own_key" && settings?.credential?.status === "active");
    if (!ready) return;
    try {
      await api.setAiMode(wsId, mode);
    } catch (error) {
      setFailed(errorId(error, AI_ERRORS, "ai.err"));
    }
  }

  async function again() {
    setBusy(true);
    try {
      await api.runModelCheck(wsId);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-5">
      {!settings.canManage && <p className="text-sm text-muted">{t("ai.readonly")}</p>}
      <fieldset className="grid gap-3 tablet:grid-cols-2">
        <legend className="sr-only">{t("ai.title")}</legend>
        {AI_MODES.map((mode) => (
          <ModeCard key={mode} mode={mode} active={settings.mode === mode} shown={view === mode} disabled={!settings.canManage} onPick={() => void pick(mode)} />
        ))}
      </fieldset>
      <ErrorLine id={failed} />
      {view === "own_key" && <KeyPanel wsId={wsId} settings={settings} />}
      {view === "device" && <DevicePanel wsId={wsId} settings={settings} />}
      {view === "own_agent" && (
        <Panel title={t("ai.mode.own_agent")}>
          <div className="flex flex-col gap-3">
            <p className="max-w-2xl text-sm">{t("ai.agent.d")}</p>
            <ButtonLink href="/me/settings/connectors" variant="secondary" size="sm" className="w-fit">
              {t("ai.agent.cta")}
            </ButtonLink>
          </div>
        </Panel>
      )}
      <CheckCard settings={settings} onAgain={() => void again()} busy={busy} />
    </div>
  );
}

export function AiSection() {
  const { t } = useI18n();
  const { data: me } = useQuery("me", () => api.me());
  const [ws, setWs] = useState("");
  const workspaces = me?.workspaces ?? [];
  const chosen = ws || workspaces[0]?.id || "";

  return (
    <div className="flex flex-col gap-5">
      <p className="max-w-2xl text-muted">{t("ai.sub")}</p>
      <p className="max-w-2xl text-sm">{t("ai.nocharge")}</p>
      {workspaces.length > 1 && (
        <label className="flex max-w-sm flex-col gap-1 text-sm">
          <span className="text-muted">{t("ai.ws")}</span>
          <select value={chosen} onChange={(event) => setWs(event.target.value)} className={field}>
            {workspaces.map((w) => (
              <option key={w.id} value={w.id}>
                {w.name}
              </option>
            ))}
          </select>
        </label>
      )}
      {chosen && <AiPanel key={chosen} wsId={chosen} />}
    </div>
  );
}
