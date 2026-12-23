import { CircleAlert, CircleCheck, Info, TriangleAlert } from "lucide-react";
import type { HTMLAttributes, ReactNode } from "react";

import { cn } from "@/lib/format";

/** A sheet, like the design system's Panel: no shadow, which is kept for the active sheet. */
export function Card({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("rounded-sheet bg-surface ring-1 ring-line", className)} {...props} />;
}

type Tone = "neutral" | "brand" | "navy" | "saffron" | "green" | "amber" | "rose" | "slate";

/*
 * Tones are brand tokens (BRAND.md §4): green, amber, rose and slate are the established,
 * unverified, contradictory and missing colours, and saffron is the Meskel highlight. A tint
 * behind text of its own colour stays at 8%.
 */
const tones: Record<Tone, string> = {
  neutral: "bg-paper text-muted ring-line",
  brand: "bg-stamp/8 text-stamp ring-stamp/30",
  navy: "bg-ink/5 text-ink ring-ink/20",
  saffron: "bg-meskel text-on-meskel ring-meskel",
  green: "bg-established/8 text-established ring-established/30",
  amber: "bg-unverified/8 text-unverified ring-unverified/30",
  rose: "bg-contradictory/8 text-contradictory ring-contradictory/30",
  slate: "bg-missing/8 text-missing ring-missing/30",
};

export function Badge({
  tone = "neutral",
  className,
  ...props
}: HTMLAttributes<HTMLSpanElement> & { tone?: Tone }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap ring-1 ring-inset",
        tones[tone],
        className,
      )}
      {...props}
    />
  );
}

export function Eyebrow({ className, ...props }: HTMLAttributes<HTMLParagraphElement>) {
  return (
    <p
      className={cn(
        "text-xs font-bold tracking-[0.14em] text-stamp uppercase",
        className,
      )}
      {...props}
    />
  );
}

/* The icon and title carry the tone; the text stays ink. */
const calloutTones = {
  info: { box: "bg-ink/5 ring-ink/15", accent: "text-ink", Icon: Info },
  success: { box: "bg-established/8 ring-established/30", accent: "text-established", Icon: CircleCheck },
  warn: { box: "bg-unverified/8 ring-unverified/30", accent: "text-unverified", Icon: TriangleAlert },
  error: { box: "bg-contradictory/8 ring-contradictory/30", accent: "text-contradictory", Icon: CircleAlert },
};

export function Callout({
  tone = "info",
  title,
  children,
  className,
}: {
  tone?: keyof typeof calloutTones;
  title?: ReactNode;
  children?: ReactNode;
  className?: string;
}) {
  const { box, accent, Icon } = calloutTones[tone];
  return (
    <div
      role={tone === "error" ? "alert" : undefined}
      className={cn("rounded-sheet flex gap-3 p-4 text-sm text-ink ring-1 ring-inset", box, className)}
    >
      <Icon className={cn("mt-0.5 size-4 shrink-0", accent)} aria-hidden />
      <div className="min-w-0 space-y-1">
        {title && <p className={cn("font-semibold", accent)}>{title}</p>}
        {children && <div className="leading-relaxed">{children}</div>}
      </div>
    </div>
  );
}

export function SectionHeading({
  eyebrow,
  title,
  lead,
  align = "left",
  className,
}: {
  eyebrow?: ReactNode;
  title: ReactNode;
  lead?: ReactNode;
  align?: "left" | "center";
  className?: string;
}) {
  return (
    <div className={cn("max-w-2xl", align === "center" && "mx-auto text-center", className)}>
      {eyebrow && <Eyebrow>{eyebrow}</Eyebrow>}
      <h2 className="mt-3 text-3xl font-bold tracking-tight text-balance text-ink sm:text-4xl">
        {title}
      </h2>
      {lead && <p className="mt-4 text-lg leading-relaxed text-pretty text-muted">{lead}</p>}
    </div>
  );
}

export function Container({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("mx-auto w-full max-w-6xl px-4 sm:px-6 lg:px-8", className)} {...props} />;
}
