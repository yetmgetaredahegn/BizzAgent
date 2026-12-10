"use client";

import { StampRing } from "@/components/ds/evidence-stamp";
import { useLang } from "@/components/language";
import { cn } from "@/lib/format";
import { statusKey, translate } from "@/lib/i18n";
import type { FieldStatus } from "@/lib/types";

/** Provenance colours (BRAND.md §4). `dot` marks one field in a compact row of statuses. */
export const STATUS_STYLE: Record<FieldStatus, { text: string; dot: string; hint: string }> = {
  established: {
    text: "text-established",
    dot: "bg-established",
    hint: "Backed by a document or photo.",
  },
  unverified: {
    text: "text-unverified",
    dot: "bg-unverified",
    hint: "Said by the applicant, not yet backed by a document.",
  },
  missing: {
    text: "text-missing",
    dot: "bg-missing",
    hint: "Not established. Left empty rather than guessed.",
  },
  contradictory: {
    text: "text-contradictory",
    dot: "bg-contradictory",
    hint: "Two pieces of evidence disagree.",
  },
};

/**
 * A field's provenance on the funding and review screens. It looks like the
 * EvidenceStamp (the same ring and colour); the label is English unless
 * `localized` asks for the applicant's language.
 */
export function StatusBadge({
  status,
  localized = false,
  size = "sm",
  className,
}: {
  status: FieldStatus;
  /** Show the label in the applicant's chosen language. */
  localized?: boolean;
  size?: "xs" | "sm";
  className?: string;
}) {
  const lang = useLang();
  const { text, hint } = STATUS_STYLE[status];
  const label = translate(localized ? lang : "en", statusKey(status));
  return (
    <span
      title={hint}
      className={cn(
        "inline-flex items-center gap-1 rounded-full py-0.5 pr-2.5 pl-0.5 font-semibold whitespace-nowrap ring-1 ring-current/40",
        size === "xs" ? "text-[11px]" : "text-xs",
        text,
        className,
      )}
    >
      <StampRing status={status} className={size === "xs" ? "size-4" : "size-[18px]"} />
      {label}
    </span>
  );
}
