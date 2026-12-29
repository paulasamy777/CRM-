import type { Metadata } from "next";
import { RequestScreen } from "@/features/requests/RequestScreen";
import { requirePermission } from "@/lib/auth/guard";

export const metadata: Metadata = { title: "Request" };

export default async function RequestPage({ params }: { params: Promise<{ id: string }> }) {
  await requirePermission("requests.view");
  const { id } = await params;
  return <RequestScreen key={id} id={id} />;
}
