import type { ReactNode } from "react";
import { SectionPage } from "@/components/shell/SectionNav";
import { REPORT_SECTIONS } from "@/features/reports/kinds";
import { requirePermission } from "@/lib/auth/guard";
import { routes } from "@/lib/routes";

const sections = REPORT_SECTIONS.map(({ key, label }) => ({ href: routes.report(key), label }));

export default async function ReportsLayout({ children }: { children: ReactNode }) {
  await requirePermission("reports.view");
  return (
    <SectionPage title="Reports" label="Reports" sections={sections}>
      {children}
    </SectionPage>
  );
}
