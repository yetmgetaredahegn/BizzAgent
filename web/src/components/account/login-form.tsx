"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { live } from "@/api/http";
import { Button } from "@/components/ui/button";
import { useI18n, type MessageId } from "@/i18n";

import { AccountFrame, accountError, ErrorLine, Field } from "./parts";

export function LoginForm() {
  const { t } = useI18n();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<MessageId | null>(null);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setFailed(null);
    try {
      await live.signIn(String(form.get("email")), String(form.get("password")));
      router.replace(window.location.hash ? `/join${window.location.hash}` : "/me");
    } catch (error) {
      setFailed(accountError(error));
      setBusy(false);
    }
  }

  return (
    <AccountFrame title={t("acc.login.title")}>
      <form onSubmit={submit} className="flex flex-col gap-5">
        <Field label={t("acc.email")} name="email" type="email" autoComplete="email" required />
        <Field label={t("acc.password")} name="password" type="password" autoComplete="current-password" required />
        <ErrorLine id={failed} />
        <Button type="submit" size="lg" disabled={busy} className="w-full tablet:w-fit">
          {t("acc.login.go")}
        </Button>
        <Link href="/forgot" className="w-fit text-sm font-semibold text-stamp hover:underline">
          {t("acc.forgot.link")}
        </Link>
        <Link href="/signup" className="w-fit text-sm font-semibold text-stamp hover:underline">
          {t("acc.noAccount")}
        </Link>
      </form>
    </AccountFrame>
  );
}
