import { notFound } from "next/navigation";

import { LIVE } from "@/api/mode";
import { CustomersScreen } from "@/components/builder/customers-screen";

export default function CustomersPage() {
  // Product only: the prototype has no data for this screen.
  if (!LIVE) notFound();
  return <CustomersScreen />;
}
