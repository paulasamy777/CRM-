import { schoolSaveInput } from "@/server/inputs";
import { readJson, staffRoute } from "@/server/route";
import { getSchool, saveSchool } from "@/server/schools";

export const GET = staffRoute<{ id: string }>("schools.view", async ({ staff, params }) => getSchool(staff, params.id));
export const PATCH = staffRoute<{ id: string }>("directory.manage", async ({ request, staff, params }) => saveSchool(staff, params.id, await readJson(request, schoolSaveInput)));
