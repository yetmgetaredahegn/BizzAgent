import { LandingFooter } from "@/components/landing/footer";
import { LandingHeader } from "@/components/landing/header";

/*
 * Public pages are always light, whatever theme was chosen in the app (.always-light,
 * generated from docs/design/tokens.json; see BRAND.md §4).
 */
export default function MarketingLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="always-light flex flex-1 flex-col bg-paper text-ink">
      <LandingHeader />
      <main className="flex-1">{children}</main>
      <LandingFooter />
    </div>
  );
}
