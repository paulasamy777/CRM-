import { redirect } from "next/navigation";
import { CONTENT_SECTIONS } from "@/features/content/sections";
import { requirePermission } from "@/lib/auth/guard";
import { routes } from "@/lib/routes";

export default async function ContentPage() {
  await requirePermission("content.manage");
  redirect(routes.contentSection(CONTENT_SECTIONS[0].key));
}
