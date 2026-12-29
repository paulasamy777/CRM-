import { roleSaveInput } from "@/server/inputs";
import { deleteRole, saveRole } from "@/server/roles";
import { readJson, staffRoute } from "@/server/route";

export const PATCH = staffRoute<{ id: string }>("roles.manage", async ({ request, staff, params }) => saveRole(staff, params.id, await readJson(request, roleSaveInput)));
export const DELETE = staffRoute<{ id: string }>("roles.manage", async ({ staff, params }) => deleteRole(staff, params.id));
