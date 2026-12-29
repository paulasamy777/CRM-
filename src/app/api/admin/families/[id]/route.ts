import { getFamily, saveFamily } from "@/server/families";
import { familyInput } from "@/server/inputs";
import { readJson, staffRoute } from "@/server/route";

export const GET = staffRoute<{ id: string }>("families.view", async ({ staff, params }) => getFamily(staff, params.id));
export const PATCH = staffRoute<{ id: string }>("directory.manage", async ({ request, staff, params }) => saveFamily(staff, params.id, await readJson(request, familyInput)));
