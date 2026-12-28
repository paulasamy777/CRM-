import "server-only";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { routes } from "../routes";
import type { StaffSession } from "../api/schemas/session";
import { PATH_HEADER, signInHref } from "./next";
import type { PermissionKey } from "./permissions";
import { getStaffSession } from "./session";

/**
 * First line of every dashboard page. A layout is not enough: Next.js does not run layouts
 * again when someone moves between pages (design 5.2). The API checks again on every call.
 */
export async function requirePermission(key: PermissionKey): Promise<StaffSession> {
  const session = await getStaffSession();
  if (!session) redirect(signInHref((await headers()).get(PATH_HEADER)));
  if (!session.permissions.includes(key)) redirect(routes.noAccess);
  return session;
}
