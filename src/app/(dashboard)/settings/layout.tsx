import type { ReactNode } from "react";
import { SectionPage } from "@/components/shell/SectionNav";
import { SETTINGS_SECTIONS } from "@/features/settings/sections";
import { requirePermission } from "@/lib/auth/guard";
import { routes } from "@/lib/routes";

const sections = SETTINGS_SECTIONS.map(({ key, label }) => ({ href: routes.settingsSection(key), label }));

export default async function SettingsLayout({ children }: { children: ReactNode }) {
  await requirePermission("settings.manage");
  return (
    <SectionPage title="Settings" label="Settings sections" sections={sections}>
      {children}
    </SectionPage>
  );
}
