"use client";

import Link from "next/link";
import { useEffect } from "react";

import { refreshLive } from "@/api/http";
import { useI18n } from "@/i18n";

import { ResendLink } from "./resend-link";

/** Reminds the person on every page. It goes away by itself after they confirm in another tab. */
export function ConfirmBanner({ email }: { email: string }) {
  const { t } = useI18n();
  useEffect(() => {
    window.addEventListener("focus", refreshLive);
    return () => window.removeEventListener("focus", refreshLive);
  }, []);
  return (
    <section aria-label={t("acc.confirm.title")} className="print-hidden flex flex-col gap-2 border-b border-line bg-surface px-4 py-3 text-sm tablet:px-5 laptop:px-8">
      <p className="max-w-3xl [overflow-wrap:anywhere]">
        <strong>{t("acc.confirm.title")}.</strong> {t("acc.confirm.d", { email })}{" "}
        <Link href="/me/settings/account" className="font-semibold text-stamp underline">
          {t("acc.confirm.wrong")}
        </Link>
      </p>
      <ResendLink />
    </section>
  );
}
