"use client";

import type { Citation } from "@/api";
import { useI18n } from "@/i18n";

/** The exact words of the source, one tap away. */
export function SourceNote({ citation }: { citation: Citation }) {
  const { t } = useI18n();
  return (
    <details className="text-sm">
      <summary className="min-touch flex w-fit cursor-pointer items-center font-semibold text-stamp">{t("dq.source")}</summary>
      <div className="flex flex-col gap-1.5 border-l-2 border-line-strong pb-1 pl-3">
        <blockquote lang="en">{citation.excerpt}</blockquote>
        <a href={citation.url} target="_blank" rel="noreferrer" className="w-fit text-stamp underline underline-offset-2">
          {citation.title}
        </a>
        {!citation.verified && <span className="text-muted">{t("dq.unreviewed")}</span>}
      </div>
    </details>
  );
}
