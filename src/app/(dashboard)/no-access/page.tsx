import type { Metadata } from "next";
import { NoAccess } from "@/components/feedback";

export const metadata: Metadata = { title: "No access" };

export default function NoAccessPage() {
  return <NoAccess />;
}
