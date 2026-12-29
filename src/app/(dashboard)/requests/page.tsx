import type { Metadata } from "next";
import { RequestsScreen } from "@/features/requests/RequestsScreen";
import { requirePermission } from "@/lib/auth/guard";

export const metadata: Metadata = { title: "Requests" };

export default async function RequestsPage() {
  await requirePermission("requests.view");
  return <RequestsScreen />;
}
