"use client";

import { useState } from "react";

import { live } from "@/api/http";
import { Panel } from "@/components/ds/page";
import { useWorkspace } from "@/components/shell/workspace-context";
import { Button } from "@/components/ui/button";
import { useI18n, type MessageId } from "@/i18n";

import { accountError, ErrorLine, Field } from "./parts";

/** The address of the account, and moving it to another one. Only where the server can send mail. */
export function EmailPanel() {
  const { t } = useI18n();
  const { me } = useWorkspace();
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
      await live.changeEmail(String(form.get("email")), String(form.get("password")));
      element.reset();
      setDone(true);
    } catch (error) {
      const id = accountError(error);
      setFailed(id === "acc.err.bad_credentials" ? "acc.err.wrong_password" : id === "acc.err.email_taken" ? "acc.err.email_used" : id);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Panel title={t("acc.mail.title")}>
      <p className="mb-3 text-sm [overflow-wrap:anywhere]">
        <strong>{me.email}</strong> {!me.unconfirmedEmail && me.canSendMail && t("acc.mail.confirmed")}
      </p>
      {me.canSendMail && (
        <form onSubmit={submit} className="flex flex-col gap-3">
          <p className="text-sm text-muted">{t("acc.mail.d")}</p>
          <Field label={t("acc.mail.new")} name="email" type="email" autoComplete="email" maxLength={254} required />
          <Field label={t("acc.change.current")} name="password" type="password" autoComplete="current-password" required />
          <ErrorLine id={failed} />
          <p role="status" className="text-sm">
            {done && me.unconfirmedEmail && t("acc.mail.sent", { email: me.unconfirmedEmail })}
          </p>
          <Button type="submit" variant="secondary" size="sm" disabled={busy} className="w-fit">
            {t("acc.mail.go")}
          </Button>
        </form>
      )}
    </Panel>
  );
}
