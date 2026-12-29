import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { REPORT_SECTIONS } from "@/features/reports/kinds";
import { ReportScreen } from "@/features/reports/ReportScreen";
import { requirePermission } from "@/lib/auth/guard";

type Props = { params: Promise<{ kind: string }> };

const find = async (params: Props["params"]) => {
  const { kind } = await params;
  return REPORT_SECTIONS.find(({ key }) => key === kind);
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: `Report: ${(await find(params))?.label ?? "Not found"}` };
}

export default async function ReportPage({ params }: Props) {
  await requirePermission("reports.view");
  const report = await find(params);
  if (!report) notFound();
  return <ReportScreen kind={report.key} />;
}
