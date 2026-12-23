"use client";

import { Menu } from "lucide-react";
import Link from "next/link";

import { START_HREF } from "@/api/mode";
import { Logo } from "@/components/ds/logo";
import { Popover } from "@/components/ds/popover";
import { LanguageSwitch } from "@/components/language";
import { ButtonLink } from "@/components/ui/button";
import { useI18n, type MessageId } from "@/i18n";

export const PAGE_WIDTH = "mx-auto w-full max-w-[1440px] px-4 tablet:px-8 laptop:px-12 desktop:px-16";

const LINKS: { href: string; label: MessageId }[] = [
  { href: "#how", label: "landing.nav.how" },
  { href: "#partners", label: "landing.nav.partners" },
  { href: "#pricing", label: "landing.nav.pricing" },
];

export function LandingHeader() {
  const { t } = useI18n();
  return (
    <header className="sticky top-0 z-40 border-b border-line bg-paper/90 backdrop-blur-sm supports-[backdrop-filter]:bg-paper/75">
      <div className={`${PAGE_WIDTH} flex h-16 items-center justify-between gap-2 tablet:gap-3`}>
        {/* A smaller lockup on phones leaves room for the language switch and the menu at 360 px. */}
        <Link href="/" aria-label="BizzAgent" className="rounded-stamp">
          <Logo size={28} className="tablet:hidden" />
          <Logo size={34} className="hidden tablet:inline-flex" />
        </Link>
        <nav aria-label="Primary" className="hidden items-center gap-1 text-[15px] font-semibold laptop:flex">
          {LINKS.map((link) => (
            <a
              key={link.href}
              href={link.href}
              className="rounded-full px-3.5 py-2 transition-colors duration-[180ms] hover:bg-stamp/8 hover:text-stamp"
            >
              {t(link.label)}
            </a>
          ))}
        </nav>
        <div className="flex items-center gap-1 tablet:gap-2">
          <LanguageSwitch />
          <ButtonLink href={START_HREF} size="sm" className="hidden tablet:inline-flex">
            {t("landing.cta.start")}
          </ButtonLink>
          {/* Below laptop the section links live in a menu; below tablet it also holds the CTA. */}
          <Popover label={t("nav.more")} trigger={<Menu className="size-5" aria-hidden />} className="laptop:hidden">
            {(close) => (
              <nav aria-label="Primary" className="flex flex-col text-base font-semibold">
                {LINKS.map((link) => (
                  <a
                    key={link.href}
                    href={link.href}
                    onClick={close}
                    className="min-touch rounded-sheet flex items-center px-3 hover:bg-stamp/8 hover:text-stamp"
                  >
                    {t(link.label)}
                  </a>
                ))}
                <ButtonLink href={START_HREF} onClick={close} className="mt-2 tablet:hidden">
                  {t("landing.cta.start")}
                </ButtonLink>
              </nav>
            )}
          </Popover>
        </div>
      </div>
    </header>
  );
}
