"use client";

import { useState } from "react";

import { live, type RunwayNumbers } from "@/api/http";
import { useQuery } from "@/api/use-query";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/i18n";
import { cn } from "@/lib/format";

import { field } from "./parts";

function Form({ saved }: { saved: RunwayNumbers | null }) {
  const { t } = useI18n();
  const [savings, setSavings] = useState(saved ? String(saved.savings) : "");
  const [spend, setSpend] = useState(saved ? String(saved.monthlySpend) : "");
  const [failed, setFailed] = useState(false);

  async function save(event: React.FormEvent) {
    event.preventDefault();
    const valid = savings.trim() !== "" && Number(savings) >= 0 && Number(spend) > 0;
    setFailed(!valid);
    if (!valid) return;
    try {
      await live.setRunway(Number(savings), Number(spend));
    } catch {
      setFailed(true);
    }
  }

  return (
    <form onSubmit={save} className="flex flex-col gap-3">
      <label className="flex flex-col gap-1 text-sm">
        {t("rw.savings")}
        <input inputMode="decimal" value={savings} onChange={(event) => setSavings(event.target.value)} className={cn(field, "num")} />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        {t("rw.spend")}
        <input inputMode="decimal" value={spend} onChange={(event) => setSpend(event.target.value)} className={cn(field, "num")} />
      </label>
      {failed && (
        <p role="alert" className="text-sm text-contradictory">
          {t("rw.err")}
        </p>
      )}
      <Button type="submit" size="sm" variant="secondary" className="w-fit">
        {t("rw.save")}
      </Button>
    </form>
  );
}

/** The caller's private savings and spending. Open until they have been entered once. */
export function RunwayForm() {
  const { t } = useI18n();
  const { data, loading } = useQuery("me-runway", () => live.getRunway());
  if (loading && data === undefined) return null;
  const form = <Form key={data ? `${data.savings}:${data.monthlySpend}` : "new"} saved={data ?? null} />;
  if (!data) return form;
  return (
    <details>
      <summary className="min-touch flex cursor-pointer items-center text-sm font-semibold text-stamp">{t("rw.edit")}</summary>
      <div className="pt-2">{form}</div>
    </details>
  );
}
