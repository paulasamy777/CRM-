import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SettingsScreen } from "@/features/settings/SettingsScreen";
import { SETTINGS_SECTIONS } from "@/features/settings/sections";
import { requirePermission } from "@/lib/auth/guard";

type Props = { params: Promise<{ section: string }> };

const find = async (params: Props["params"]) => {
  const { section } = await params;
  return SETTINGS_SECTIONS.find(({ key }) => key === section);
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: `Settings: ${(await find(params))?.label ?? "Not found"}` };
}

export default async function SettingsSectionPage({ params }: Props) {
  await requirePermission("settings.manage");
  const section = await find(params);
  if (!section) notFound();
  return <SettingsScreen section={section.key} />;
}
