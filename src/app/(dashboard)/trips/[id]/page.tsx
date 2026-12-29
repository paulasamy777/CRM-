import { redirect } from "next/navigation";
import { requirePermission } from "@/lib/auth/guard";
import { routes } from "@/lib/routes";

export default async function TripPage({ params }: { params: Promise<{ id: string }> }) {
  await requirePermission("trips.view");
  redirect(routes.trip((await params).id));
}
