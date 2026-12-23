"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { live } from "@/api/http";
import { Button } from "@/components/ui/button";
import { useI18n, type MessageId } from "@/i18n";

import { AccountFrame, accountError, ErrorLine, Field } from "./parts";

/** The code travels after "#", so it never reaches a server log. */
export function ResetForm() {
  const { t } = useI18n();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<MessageId | null>(null);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const password = String(new FormData(event.currentTarget).get("password"));
    const code = window.location.hash.slice(1);
    setFailed(null);
    // A link that lost its end would otherwise be reported as a wrong password.
    if (code.length < 20) return setFailed("acc.err.reset_invalid");
    setBusy(true);
    try {
      await live.resetPassword(code, password);
      router.replace("/me");
    } catch (error) {
      setFailed(accountError(error));
      setBusy(false);
    }
  }

  return (
    <AccountFrame title={t("acc.reset.title")} sub={t("acc.reset.sub")}>
      <form onSubmit={submit} className="flex flex-col gap-5">
        <Field label={t("acc.newPassword")} hint={t("acc.password.hint")} name="password" type="password" autoComplete="new-password" minLength={10} maxLength={200} required />
        <ErrorLine id={failed} />
        <Button type="submit" size="lg" disabled={busy} className="w-full tablet:w-fit">
          {t("acc.reset.go")}
        </Button>
        {failed === "acc.err.reset_invalid" && (
          <Link href="/forgot" className="w-fit text-sm font-semibold text-stamp hover:underline">
            {t("acc.reset.again")}
          </Link>
        )}
      </form>
    </AccountFrame>
  );
}
