import { LandingFooter } from "@/components/landing/footer";
import { LandingHeader } from "@/components/landing/header";

/*
 * Public pages wear the stamp-ink blue trial palette (.brand-blue, generated from
 * docs/design/tokens.json; see BRAND.md §4). The app screens keep the live palette
 * until the whole brand switches.
 */
export default function MarketingLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="brand-blue flex flex-1 flex-col bg-paper text-ink">
      <LandingHeader />
      <main className="flex-1">{children}</main>
      <LandingFooter />
    </div>
  );
}
