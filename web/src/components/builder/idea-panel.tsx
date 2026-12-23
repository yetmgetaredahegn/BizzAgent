"use client";

import { useState } from "react";

import { live } from "@/api/http";
import { LIVE } from "@/api/mode";
import { Panel } from "@/components/ds/page";
import { useWorkspace } from "@/components/shell/workspace-context";
import { Button } from "@/components/ui/button";
import { useI18n, type MessageId } from "@/i18n";
import { cn } from "@/lib/format";

import { BLD_ERRORS, errorId, field } from "./parts";

/** The idea in the builder's own words. In the product they write it here; the prototype gets it from the demo interview. */
export function IdeaPanel({ idea, canManage }: { idea: string; canManage: boolean }) {
  const { t } = useI18n();
  const { workspace } = useWorkspace();
  const [draft, setDraft] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<MessageId | null>(null);
  const canEdit = LIVE && canManage;
  const editing = canEdit && (draft !== null || !idea);

  async function save(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setFailed(null);
    try {
      await live.setIdea(workspace.id, draft ?? "");
      setDraft(null);
    } catch (error) {
      setFailed(errorId(error, BLD_ERRORS, "bld.err"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Panel title={t("bld.val.idea")}>
      {editing ? (
        <form onSubmit={save} className="flex flex-col gap-3">
          <label className="flex flex-col gap-1.5">
            <span>{t("idea.label")}</span>
            <textarea value={draft ?? ""} onChange={(event) => setDraft(event.target.value)} rows={3} maxLength={1000} required className={cn(field, "h-auto py-2")} />
          </label>
          {failed && (
            <p role="alert" className="text-sm text-contradictory">
              {t(failed)}
            </p>
          )}
          <div className="flex gap-2">
            <Button type="submit" size="sm" disabled={busy || !draft?.trim()}>
              {t("idea.save")}
            </Button>
            {idea && (
              <Button variant="ghost" size="sm" onClick={() => setDraft(null)}>
                {t("action.cancel")}
              </Button>
            )}
          </div>
        </form>
      ) : (
        <div className="flex flex-wrap items-start justify-between gap-3">
          {idea ? <blockquote className="min-w-0 flex-1 font-display text-lg leading-snug break-words">{idea}</blockquote> : <p className="text-muted">{t("bld.val.empty")}</p>}
          {canEdit && (
            <Button variant="secondary" size="sm" onClick={() => setDraft(idea)}>
              {t("idea.edit")}
            </Button>
          )}
        </div>
      )}
    </Panel>
  );
}
