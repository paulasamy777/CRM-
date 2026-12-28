import type { Metadata } from "next";
import { PageHeader } from "@/components/shell/PageHeader";

export const metadata: Metadata = { title: "Payments" };

export default function PaymentsPage() {
  return <PageHeader title="Payments" />;
}
