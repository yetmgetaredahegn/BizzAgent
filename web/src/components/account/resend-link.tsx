"use client";

import { useState } from "react";

import { live } from "@/api/http";
import { Button } from "@/components/ui/button";
import { useI18n, type MessageId } from "@/i18n";

import { accountError, ErrorLine } from "./parts";

/** Sends the confirmation link again, and says so only once the mail server has taken it. */
export function ResendLink() {
  const { t } = useI18n();
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [failed, setFailed] = useState<MessageId | null>(null);

  async function resend() {
    setBusy(true);
    setSent(false);
    setFailed(null);
    try {
      await live.resendConfirmation();
      setSent(true);
    } catch (error) {
      setFailed(accountError(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
      <Button variant="secondary" size="sm" disabled={busy} onClick={() => void resend()}>
        {t("acc.confirm.resend")}
      </Button>
      <p role="status" className="text-sm">
        {sent && t("acc.confirm.sent")}
      </p>
      <ErrorLine id={failed} />
    </div>
  );
}
