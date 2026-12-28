import type { Metadata } from "next";
import { PageHeader } from "@/components/shell/PageHeader";

export const metadata: Metadata = { title: "Team" };

export default function TeamPage() {
  return <PageHeader title="Team" />;
}
