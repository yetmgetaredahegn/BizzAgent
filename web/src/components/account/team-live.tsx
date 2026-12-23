"use client";

import { useState } from "react";

import { live } from "@/api/http";
import { useQuery } from "@/api/use-query";
import { field } from "@/components/builder/parts";
import { Page, Panel } from "@/components/ds/page";
import { useWorkspace } from "@/components/shell/workspace-context";
import { Button } from "@/components/ui/button";
import { useI18n, type MessageId } from "@/i18n";
import { cn } from "@/lib/format";

import { accountError, ErrorLine } from "./parts";

const ROLES = ["co_founder", "member", "viewer"] as const;

function InviteForm({ wsId }: { wsId: string }) {
  const { t } = useI18n();
  const [role, setRole] = useState<(typeof ROLES)[number]>("co_founder");
  const [link, setLink] = useState("");
  const [copied, setCopied] = useState(false);
  const [failed, setFailed] = useState<MessageId | null>(null);

  async function make() {
    setFailed(null);
    setCopied(false);
    try {
      const { code } = await live.invite(wsId, role);
      setLink(`${window.location.origin}/join#${code}`);
    } catch (error) {
      setFailed(accountError(error));
    }
  }

  return (
    <Panel title={t("crew.invite")}>
      <div className="flex flex-col gap-3">
        <p className="text-sm text-muted">{t("crew.invite.d")}</p>
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-semibold">{t("crew.role")}</span>
          <select value={role} onChange={(event) => setRole(event.target.value as typeof role)} className={field}>
            {ROLES.map((id) => (
              <option key={id} value={id}>
                {t(`crew.role.${id}`)}
              </option>
            ))}
          </select>
        </label>
        <Button size="sm" className="w-fit" onClick={() => void make()}>
          {t("crew.make")}
        </Button>
        <ErrorLine id={failed} />
        {link && (
          <div role="status" className="flex flex-col gap-2">
            <label className="flex flex-col gap-1 text-sm">
              {t("crew.code")}
              <input readOnly value={link} onFocus={(event) => event.target.select()} className={cn(field, "num text-sm")} />
            </label>
            <Button variant="secondary" size="sm" className="w-fit" onClick={() => void navigator.clipboard.writeText(link).then(() => setCopied(true), () => undefined)}>
              {t(copied ? "crew.copied" : "crew.copy")}
            </Button>
          </div>
        )}
      </div>
    </Panel>
  );
}

export function TeamLive() {
  const { t } = useI18n();
  const { workspace } = useWorkspace();
  const { data } = useQuery(`members:${workspace.id}`, () => live.listMembers(workspace.id));
  const [failed, setFailed] = useState<MessageId | null>(null);
  const canManage = workspace.role === "owner" || workspace.role === "co_founder";
  return (
    <Page eyebrow={workspace.name} title={t("crew.title")}>
      <p className="max-w-2xl text-muted">{t("crew.sub")}</p>
      <Panel>
        <ul className="ledger-rule">
          {(data ?? []).map((member) => (
            <li key={member.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 first:pt-0 last:pb-0">
              <span>
                <strong className="block">{member.name}</strong>
                <span className="text-sm text-muted">{t(`crew.role.${member.role}` as MessageId)}</span>
              </span>
              {canManage && member.role !== "owner" && (
                <Button variant="ghost" size="sm" onClick={() => void live.removeMember(workspace.id, member.id).catch((error) => setFailed(accountError(error)))}>
                  {t("crew.remove")}
                  <span className="sr-only">: {member.name}</span>
                </Button>
              )}
            </li>
          ))}
        </ul>
        <ErrorLine id={failed} />
      </Panel>
      {canManage && <InviteForm wsId={workspace.id} />}
    </Page>
  );
}
