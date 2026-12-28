import type { Metadata } from "next";
import { PageHeader } from "@/components/shell/PageHeader";

export const metadata: Metadata = { title: "Schools" };

export default function SchoolsPage() {
  return <PageHeader title="Schools" />;
}
