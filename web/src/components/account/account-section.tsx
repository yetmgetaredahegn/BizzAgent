"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { live } from "@/api/http";
import { Panel } from "@/components/ds/page";
import { Button, buttonClass } from "@/components/ui/button";
import { useI18n, type MessageId } from "@/i18n";

import { EmailPanel } from "./email-panel";
import { accountError, ErrorLine, Field } from "./parts";
import { PasswordPanel } from "./password-panel";

export function AccountSection() {
  const { t } = useI18n();
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<MessageId | null>(null);

  async function remove(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setFailed(null);
    try {
      await live.deleteAccount(password);
      router.replace("/");
    } catch (error) {
      const id = accountError(error);
      setFailed(id === "acc.err.bad_credentials" ? "acc.err.wrong_password" : id);
      setBusy(false);
    }
  }

  return (
    <div className="flex max-w-2xl flex-col gap-5">
      <EmailPanel />
      <PasswordPanel />
      <Panel title={t("acc.data.title")}>
        <p className="mb-3 text-sm text-muted">{t("acc.data.d")}</p>
        <a href={live.exportUrl} download="bizzagent-export.json" className={buttonClass("secondary", "sm")}>
          {t("acc.data.go")}
        </a>
      </Panel>
      <Panel title={t("acc.delete.title")}>
        <form onSubmit={remove} className="flex flex-col gap-3">
          <p className="text-sm text-muted">{t("acc.delete.d")}</p>
          <Field label={t("acc.delete.password")} type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} />
          <ErrorLine id={failed} />
          <Button type="submit" variant="danger" size="sm" disabled={busy || !password} className="w-fit">
            {t("acc.delete.go")}
          </Button>
        </form>
      </Panel>
    </div>
  );
}
