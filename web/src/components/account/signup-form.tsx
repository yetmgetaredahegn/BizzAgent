"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { live } from "@/api/http";
import { field } from "@/components/builder/parts";
import { Button } from "@/components/ui/button";
import { useI18n, type MessageId } from "@/i18n";
import { cn } from "@/lib/format";

import { AccountFrame, accountError, ErrorLine, Field } from "./parts";

export function SignUpForm() {
  const { t, lang } = useI18n();
  const router = useRouter();
  const [kind, setKind] = useState<"explorer" | "team">("explorer");
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<MessageId | null>(null);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const text = (name: string) => String(form.get(name) ?? "");
    setBusy(true);
    setFailed(null);
    try {
      await live.signUp({ email: text("email"), password: text("password"), name: text("name"), workspace: text("workspace"), idea: text("idea"), kind, language: lang });
      // An invitation link that led here is finished on the join page.
      router.replace(window.location.hash ? `/join${window.location.hash}` : "/me");
    } catch (error) {
      setFailed(accountError(error));
      setBusy(false);
    }
  }

  return (
    <AccountFrame title={t("acc.signup.title")} sub={t("acc.signup.sub")}>
      <form onSubmit={submit} className="flex flex-col gap-5">
        <Field label={t("acc.name")} name="name" autoComplete="name" required maxLength={80} />
        <Field label={t("acc.email")} name="email" type="email" autoComplete="email" required maxLength={254} />
        <Field label={t("acc.password")} name="password" type="password" autoComplete="new-password" required minLength={10} maxLength={200} hint={t("acc.password.hint")} />
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2 text-sm font-semibold">{t("acc.kind")}</legend>
          <div className="grid grid-cols-2 gap-2">
            {(["explorer", "team"] as const).map((id) => (
              <label key={id} className={cn("rounded-sheet min-touch flex cursor-pointer items-center gap-2 bg-surface px-3 ring-1", kind === id ? "ring-2 ring-stamp" : "ring-line-strong")}>
                <input type="radio" name="kind" checked={kind === id} onChange={() => setKind(id)} className="accent-stamp" />
                {t(`acc.kind.${id}`)}
              </label>
            ))}
          </div>
        </fieldset>
        <Field label={t("acc.workspace")} name="workspace" required maxLength={80} />
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-semibold">{t("acc.idea")}</span>
          <textarea name="idea" rows={3} maxLength={1000} className={cn(field, "h-auto py-2 text-base")} />
          <span className="text-muted">{t("acc.idea.hint")}</span>
        </label>
        <ErrorLine id={failed} />
        <Button type="submit" size="lg" disabled={busy} className="w-full tablet:w-fit">
          {t("acc.signup.go")}
        </Button>
        <Link href="/login" className="w-fit text-sm font-semibold text-stamp hover:underline">
          {t("acc.haveAccount")}
        </Link>
      </form>
    </AccountFrame>
  );
}
