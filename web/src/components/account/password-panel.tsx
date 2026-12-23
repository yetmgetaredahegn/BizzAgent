"use client";

import { useState } from "react";

import { live } from "@/api/http";
import { Panel } from "@/components/ds/page";
import { Button } from "@/components/ui/button";
import { useI18n, type MessageId } from "@/i18n";

import { accountError, ErrorLine, Field } from "./parts";

export function PasswordPanel() {
  const { t } = useI18n();
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [failed, setFailed] = useState<MessageId | null>(null);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const element = event.currentTarget;
    const form = new FormData(element);
    setBusy(true);
    setDone(false);
    setFailed(null);
    try {
      await live.changePassword(String(form.get("current")), String(form.get("password")));
      element.reset();
      setDone(true);
    } catch (error) {
      const id = accountError(error);
      setFailed(id === "acc.err.bad_credentials" ? "acc.err.wrong_password" : id);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Panel title={t("acc.change.title")}>
      <form onSubmit={submit} className="flex flex-col gap-3">
        <p className="text-sm text-muted">{t("acc.change.d")}</p>
        <Field label={t("acc.change.current")} name="current" type="password" autoComplete="current-password" required />
        <Field label={t("acc.newPassword")} hint={t("acc.password.hint")} name="password" type="password" autoComplete="new-password" minLength={10} maxLength={200} required />
        <ErrorLine id={failed} />
        <p role="status" className="text-sm">
          {done && t("acc.change.done")}
        </p>
        <Button type="submit" variant="secondary" size="sm" disabled={busy} className="w-fit">
          {t("acc.change.go")}
        </Button>
      </form>
    </Panel>
  );
}
