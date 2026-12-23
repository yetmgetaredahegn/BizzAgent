import { redirect } from "next/navigation";

import { LIVE } from "@/api/mode";
import { OnboardingFrame } from "@/components/onboarding/frame";

export default function StartLayout({ children }: { children: React.ReactNode }) {
  if (LIVE) redirect("/signup");
  return <OnboardingFrame>{children}</OnboardingFrame>;
}
