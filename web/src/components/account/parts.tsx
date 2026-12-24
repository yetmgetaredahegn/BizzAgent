"use client";

import Link from "next/link";
import type { InputHTMLAttributes, ReactNode } from "react";

import { field } from "@/components/builder/parts";
import { LogoMark } from "@/components/ds/logo";
import { LanguageMenu } from "@/components/shell/switchers";
import { useI18n, type MessageId } from "@/i18n";
import { cn } from "@/lib/format";

const KNOWN = ["bad_credentials", "email_taken", "rate_limited", "validation_error", "invite_invalid", "reset_invalid", "network", "owner_stays", "forbidden_action", "email_unconfirmed", "confirm_invalid", "mail_limit", "mail_failed"];

export function accountError(error: unknown): MessageId {
  const code = error instanceof Error ? error.message : "";
  return `acc.err.${KNOWN.includes(code) ? code : "generic"}` as MessageId;
}

export function ErrorLine({ id }: { id: MessageId | null }) {
  const { t } = useI18n();
  if (!id) return null;
  return (
    <p role="alert" className="text-sm text-contradictory">
      {t(id)}
    </p>
  );
}

export function Field({ label, hint, className, ...props }: { label: string; hint?: string } & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className="flex flex-col gap-1 text-sm">
      <span className="font-semibold">{label}</span>
      <input className={cn(field, "text-base", className)} {...props} />
      {hint && <span className="text-muted">{hint}</span>}
    </label>
  );
}

/** One question set per page: logo, language, and the form. */
export function AccountFrame({ title, sub, children }: { title: string; sub?: string; children: ReactNode }) {
  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-lg flex-col px-4 tablet:px-6">
      <header className="flex items-center justify-between py-4">
        <Link href="/" aria-label="BizzAgent">
          <LogoMark size={34} />
        </Link>
        <LanguageMenu />
      </header>
      <main id="main" className="flex flex-col gap-6 py-8 tablet:py-12">
        <div className="flex flex-col gap-2">
          <h1 className="font-display text-[clamp(1.75rem,6vw,2.5rem)] leading-tight font-bold">{title}</h1>
          {sub && <p className="text-muted">{sub}</p>}
        </div>
        {children}
      </main>
    </div>
  );
}
