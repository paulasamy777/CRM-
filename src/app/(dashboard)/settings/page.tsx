import { redirect } from "next/navigation";
import { SETTINGS_SECTIONS } from "@/features/settings/sections";
import { requirePermission } from "@/lib/auth/guard";
import { routes } from "@/lib/routes";

export default async function SettingsPage() {
  await requirePermission("settings.manage");
  redirect(routes.settingsSection(SETTINGS_SECTIONS[0].key));
}
