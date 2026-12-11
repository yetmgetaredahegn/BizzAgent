"use client";

import { ArrowRight } from "lucide-react";
import Link from "next/link";

import type { NextAction } from "@/api";
import { useMsg } from "@/i18n";
import { cn } from "@/lib/format";

/** The next best actions, each with the reason behind it. A highlighted one is the single thing to do first. */
export function NextActionList({ actions }: { actions: NextAction[] }) {
  const msg = useMsg();
  return (
    <ul className="flex flex-col gap-2">
      {actions.map((action) => (
        <li key={action.id}>
          <Link
            href={action.href}
            className={cn(
              "rounded-sheet group flex items-center justify-between gap-3 p-4 ring-1 transition-shadow hover:shadow-sheet",
              action.highlight ? "bg-meskel text-on-meskel ring-meskel" : "bg-surface ring-line",
            )}
          >
            <span className="min-w-0">
              <strong className="block leading-snug">{msg(action.title)}</strong>
              <span className={cn("mt-0.5 block text-sm", action.highlight ? "text-on-meskel" : "text-muted")}>{msg(action.why)}</span>
            </span>
            <ArrowRight className="size-5 shrink-0 transition-transform group-hover:translate-x-0.5" aria-hidden />
          </Link>
        </li>
      ))}
    </ul>
  );
}
