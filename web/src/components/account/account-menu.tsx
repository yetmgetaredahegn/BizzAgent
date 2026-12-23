"use client";

import { LogOut, Settings, UserRound } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";

import { live } from "@/api/http";
import { Popover } from "@/components/ds/popover";
import { useI18n } from "@/i18n";

const row = "min-touch rounded-sheet flex items-center gap-2 px-3 py-2 text-left font-semibold hover:bg-ink/5";

export function AccountMenu({ name }: { name: string }) {
  const { t } = useI18n();
  const router = useRouter();
  return (
    <Popover label={t("acc.menu")} trigger={<UserRound className="size-5 text-muted" aria-hidden />} panelClassName="tablet:w-64">
      {(close) => (
        <div className="flex flex-col gap-1">
          <p className="truncate px-3 pt-1 text-sm text-muted">{name}</p>
          <Link href="/me/settings/account" onClick={close} className={row}>
            <Settings className="size-4" aria-hidden /> {t("st.tab.account")}
          </Link>
          <button
            type="button"
            onClick={async () => {
              await live.signOut();
              router.replace("/login");
            }}
            className={row}
          >
            <LogOut className="size-4" aria-hidden /> {t("acc.logout")}
          </button>
        </div>
      )}
    </Popover>
  );
}
