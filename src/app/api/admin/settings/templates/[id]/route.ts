import { templateInput } from "@/server/inputs";
import { readJson, staffRoute } from "@/server/route";
import { saveTemplate } from "@/server/settings";

export const PATCH = staffRoute<{ id: string }>("settings.manage", async ({ request, staff, params }) => saveTemplate(staff, params.id, await readJson(request, templateInput)));
