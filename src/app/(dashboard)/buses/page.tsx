import type { Metadata } from "next";
import { BoardScreen } from "@/features/logistics/BoardScreen";
import { requirePermission } from "@/lib/auth/guard";

export const metadata: Metadata = { title: "Buses" };

export default async function BusesPage() {
  await requirePermission("logistics.view");
  return <BoardScreen kind="buses" />;
}
