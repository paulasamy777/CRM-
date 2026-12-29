import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ContentScreen } from "@/features/content/ContentScreen";
import { CONTENT_SECTIONS } from "@/features/content/sections";
import { requirePermission } from "@/lib/auth/guard";

type Props = { params: Promise<{ section: string }> };

const find = async (params: Props["params"]) => {
  const { section } = await params;
  return CONTENT_SECTIONS.find(({ key }) => key === section);
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: `Content: ${(await find(params))?.label ?? "Not found"}` };
}

export default async function ContentSectionPage({ params }: Props) {
  await requirePermission("content.manage");
  const section = await find(params);
  if (!section) notFound();
  return <ContentScreen section={section.key} />;
}
