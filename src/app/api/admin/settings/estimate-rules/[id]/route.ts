import { ruleSaveInput } from "@/server/inputs";
import { readJson, staffRoute } from "@/server/route";
import { saveRule } from "@/server/settings";

export const PATCH = staffRoute<{ id: string }>("settings.manage", async ({ request, staff, params }) => saveRule(staff, params.id, await readJson(request, ruleSaveInput)));
