import { roleInput } from "@/server/inputs";
import { createRole, listRoles } from "@/server/roles";
import { readJson, staffRoute } from "@/server/route";

export const GET = staffRoute("roles.manage", async () => listRoles());
export const POST = staffRoute("roles.manage", async ({ request, staff }) => createRole(staff, await readJson(request, roleInput)));
