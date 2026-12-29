import type { Metadata } from "next";
import { TeamScreen } from "@/features/team/TeamScreen";
import { requirePermission } from "@/lib/auth/guard";

export const metadata: Metadata = { title: "Team" };

export default async function TeamPage() {
  await requirePermission("team.manage");
  return <TeamScreen />;
}
