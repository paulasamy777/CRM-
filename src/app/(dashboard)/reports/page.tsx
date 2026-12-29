import { redirect } from "next/navigation";
import { requirePermission } from "@/lib/auth/guard";
import { routes } from "@/lib/routes";

export default async function ReportsPage() {
  await requirePermission("reports.view");
  redirect(routes.report("revenue"));
}
