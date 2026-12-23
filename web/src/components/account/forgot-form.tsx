"use client";

import Link from "next/link";
import { useState } from "react";

import { live } from "@/api/http";
import { Button } from "@/components/ui/button";
import { useI18n, type MessageId } from "@/i18n";

import { AccountFrame, accountError, ErrorLine, Field } from "./parts";

export function ForgotForm() {
  const { t } = useI18n();
  const [busy, setBusy] = useState(false);
  const [answer, setAnswer] = useState<MessageId | null>(null);
  const [failed, setFailed] = useState<MessageId | null>(null);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const email = String(new FormData(event.currentTarget).get("email"));
    setBusy(true);
    setFailed(null);
    setAnswer(null);
    try {
      const { mail } = await live.forgotPassword(email);
      setAnswer(mail ? "acc.forgot.sent" : "acc.forgot.noMail");
    } catch (error) {
      setFailed(accountError(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <AccountFrame title={t("acc.forgot.title")} sub={t("acc.forgot.sub")}>
      <form onSubmit={submit} className="flex flex-col gap-5">
        <Field label={t("acc.email")} name="email" type="email" autoComplete="email" required />
        <ErrorLine id={failed} />
        <p role="status" className="text-sm">
          {answer && t(answer)}
        </p>
        <Button type="submit" size="lg" disabled={busy} className="w-full tablet:w-fit">
          {t("acc.forgot.go")}
        </Button>
        <Link href="/login" className="w-fit text-sm font-semibold text-stamp hover:underline">
          {t("acc.forgot.back")}
        </Link>
      </form>
    </AccountFrame>
  );
}
