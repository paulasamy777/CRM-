import type { Metadata } from "next";
import { PageHeader } from "@/components/shell/PageHeader";

export const metadata: Metadata = { title: "Buses" };

export default function BusesPage() {
  return <PageHeader title="Buses" />;
}
