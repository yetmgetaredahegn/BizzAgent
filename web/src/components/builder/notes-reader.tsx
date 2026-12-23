"use client";

import { useState } from "react";

import { live, type NotesReading } from "@/api/http";
import { useQuery } from "@/api/use-query";
import { ErrorLine } from "@/components/account/parts";
import { useWorkspace } from "@/components/shell/workspace-context";
import { Button } from "@/components/ui/button";
import { useI18n, type MessageId } from "@/i18n";

import { agentError, area } from "./parts";

function Found({ quote, found, missing }: { quote: string | null; found: MessageId; missing: MessageId }) {
  const { t } = useI18n();
  if (!quote) return <li>{t(missing)}</li>;
  return (
    <li>
      {t(found)} <q className="font-semibold">{quote}</q>
    </li>
  );
}

/** Fills the interview form from rough notes. It shows the exact words behind each answer; the builder checks and logs. */
export function NotesReader({ onRead }: { onRead: (reading: NotesReading) => void }) {
  const { t, lang } = useI18n();
  const { workspace } = useWorkspace();
  const { data } = useQuery(`guide:${workspace.id}`, () => live.getGuide(workspace.id));
  const [notes, setNotes] = useState("");
  const [reading, setReading] = useState<NotesReading | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<MessageId | null>(null);
  if (!data?.ready) return null;

  async function read(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setFailed(null);
    setReading(null);
    try {
      const result = await live.readNotes(workspace.id, notes, lang);
      setReading(result);
      onRead(result);
    } catch (error) {
      setFailed(agentError(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <details className="rounded-stamp px-3 ring-1 ring-line">
      <summary className="min-touch flex cursor-pointer items-center font-semibold text-stamp">{t("rd.open")}</summary>
      <form onSubmit={read} className="flex flex-col gap-3 pb-3">
        <label className="flex flex-col gap-1 text-sm">
          <span className="text-muted">{t("rd.label")}</span>
          <textarea value={notes} onChange={(event) => setNotes(event.target.value)} rows={5} minLength={20} maxLength={20000} required className={area} />
        </label>
        <p className="text-sm text-muted">{t("rd.hint")}</p>
        <Button type="submit" variant="secondary" size="sm" className="w-fit" disabled={busy || notes.trim().length < 20}>
          {t(busy ? "rd.going" : "rd.go")}
        </Button>
        <ErrorLine id={failed} />
        {reading && (
          <div role="status" className="flex flex-col gap-1.5 text-sm">
            <ul className="flex flex-col gap-1">
              <Found quote={reading.problemQuote} found="rd.problem" missing="rd.problem.none" />
              <Found quote={reading.payQuote} found="rd.pay" missing="rd.pay.none" />
            </ul>
            <p className="font-semibold">{t("rd.done")}</p>
          </div>
        )}
      </form>
    </details>
  );
}
