import { redirect } from "next/navigation";

import { SECTIONS } from "@/components/settings/sections-list";

export default function SettingsIndex() {
  redirect(`/me/settings/${SECTIONS[0]}`);
}
