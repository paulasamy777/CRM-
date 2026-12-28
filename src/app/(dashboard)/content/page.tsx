import type { Metadata } from "next";
import { PageHeader } from "@/components/shell/PageHeader";

export const metadata: Metadata = { title: "Content" };

export default function ContentPage() {
  return <PageHeader title="Content" />;
}
