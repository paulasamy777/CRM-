import type { Metadata } from "next";
import { PageHeader } from "@/components/shell/PageHeader";

export const metadata: Metadata = { title: "ID review" };

export default function IdReviewPage() {
  return <PageHeader title="ID review" />;
}
