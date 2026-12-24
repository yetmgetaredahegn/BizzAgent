"use client";

import { useState } from "react";

import { live } from "@/api/http";
import { Button, ButtonLink } from "@/components/ui/button";
import { useI18n, type MessageId } from "@/i18n";

import { AccountFrame, accountError, ErrorLine } from "./parts";

/**
 * Where the link in the mail leads. It asks for a click, because mail filters open links by
 * themselves. The code travels after "#", so it never reaches a server log.
 */
export function VerifyForm() {
  const { t } = useI18n();
  const [state, setState] = useState<"ask" | "busy" | "done">("ask");
  const [failed, setFailed] = useState<MessageId | null>(null);

  async function confirm() {
    const code = window.location.hash.slice(1);
    setFailed(null);
    // A link that lost its end would otherwise be reported as a wrong password.
    if (code.length < 20) return setFailed("acc.err.confirm_invalid");
    setState("busy");
    try {
      await live.confirmEmail(code);
      setState("done");
    } catch (error) {
      setFailed(accountError(error));
      setState("ask");
    }
  }

  return (
    <AccountFrame title={t("acc.verify.title")} sub={state === "done" ? undefined : t("acc.verify.sub")}>
      <div className="flex flex-col gap-5">
        <p role="status">{state === "done" && t("acc.verify.done")}</p>
        <ErrorLine id={failed} />
        {state === "done" ? (
          <ButtonLink href="/me" size="lg" className="w-full tablet:w-fit">
            {t("acc.verify.next")}
          </ButtonLink>
        ) : (
          <Button size="lg" disabled={state === "busy"} className="w-full tablet:w-fit" onClick={() => void confirm()}>
            {t("acc.verify.go")}
          </Button>
        )}
      </div>
    </AccountFrame>
  );
}
