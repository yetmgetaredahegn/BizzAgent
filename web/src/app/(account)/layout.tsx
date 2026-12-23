import { notFound } from "next/navigation";

import { LIVE } from "@/api/mode";

/** Real accounts exist only on the backend; the prototype has its own demo onboarding under /start. */
export default function AccountLayout({ children }: { children: React.ReactNode }) {
  if (!LIVE) notFound();
  return children;
}
