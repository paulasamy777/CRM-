import type { ReactNode } from "react";
import { SectionPage } from "@/components/shell/SectionNav";
import { CONTENT_SECTIONS } from "@/features/content/sections";
import { requirePermission } from "@/lib/auth/guard";
import { routes } from "@/lib/routes";

const sections = CONTENT_SECTIONS.map(({ key, label }) => ({ href: routes.contentSection(key), label }));

export default async function ContentLayout({ children }: { children: ReactNode }) {
  await requirePermission("content.manage");
  return (
    <SectionPage title="Content" label="Content sections" sections={sections}>
      {children}
    </SectionPage>
  );
}
