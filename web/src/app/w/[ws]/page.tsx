import { redirect } from "next/navigation";

import { LIVE, workspaceHome } from "@/api/mode";
import { HomeScreen } from "@/components/home/home-screen";

export default async function WorkspaceHome({ params }: PageProps<"/w/[ws]">) {
  if (LIVE) redirect(workspaceHome({ id: (await params).ws, type: "team" }));
  return <HomeScreen />;
}
