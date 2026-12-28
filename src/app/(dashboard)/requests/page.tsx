import type { Metadata } from "next";
import { PageHeader } from "@/components/shell/PageHeader";

export const metadata: Metadata = { title: "Requests" };

export default function RequestsPage() {
  return <PageHeader title="Requests" />;
}
