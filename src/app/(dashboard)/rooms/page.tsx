import type { Metadata } from "next";
import { BoardScreen } from "@/features/logistics/BoardScreen";
import { requirePermission } from "@/lib/auth/guard";

export const metadata: Metadata = { title: "Rooms" };

export default async function RoomsPage() {
  await requirePermission("logistics.view");
  return <BoardScreen kind="rooms" />;
}
