"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

import { workspaceHome } from "@/api/mode";
import { useWorkspace } from "@/components/shell/workspace-context";

/** After signing in: go to the workspace the person used last (the shell picks it). */
export function FirstWorkspace() {
  const router = useRouter();
  const { workspace } = useWorkspace();
  useEffect(() => router.replace(workspaceHome(workspace)), [router, workspace]);
  return null;
}
