"use client";

import { useRouter } from "next/navigation";
import { useState, useSyncExternalStore } from "react";

import { live } from "@/api/http";
import { Button } from "@/components/ui/button";
import { useI18n, type MessageId } from "@/i18n";

import { AccountFrame, accountError, ErrorLine, Field } from "./parts";

const noChange = () => () => {};

/** The code travels after "#", so it never reaches a server log. */
export function JoinForm() {
  const { t } = useI18n();
  const router = useRouter();
  const fromLink = useSyncExternalStore(noChange, () => window.location.hash.slice(1), () => "");
  const [typed, setTyped] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<MessageId | null>(null);
  const code = (typed ?? fromLink).trim();

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setFailed(null);
    try {
      const { id } = await live.acceptInvite(code);
      router.replace(`/w/${id}/journey`);
    } catch (error) {
      if (error instanceof Error && error.message === "signed_out") router.push(`/signup#${encodeURIComponent(code)}`);
      else setFailed(accountError(error));
      setBusy(false);
    }
  }

  return (
    <AccountFrame title={t("acc.join.title")} sub={t("acc.join.sub")}>
      <form onSubmit={submit} className="flex flex-col gap-5">
        <Field label={t("acc.join.code")} value={code} onChange={(event) => setTyped(event.target.value)} autoComplete="off" required className="num" />
        <ErrorLine id={failed} />
        <Button type="submit" size="lg" disabled={busy || code.length < 20} className="w-full tablet:w-fit">
          {t("acc.join.go")}
        </Button>
      </form>
    </AccountFrame>
  );
}
