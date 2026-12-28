import type { Metadata } from "next";
import { PageHeader } from "@/components/shell/PageHeader";

export const metadata: Metadata = { title: "Trips" };

export default function TripsPage() {
  return <PageHeader title="Trips" />;
}
