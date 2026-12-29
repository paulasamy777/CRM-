import { adjustmentsInput } from "@/server/inputs";
import { readJson, staffRoute } from "@/server/route";
import { saveAdjustments } from "@/server/settings";

export const PUT = staffRoute("settings.manage", async ({ request, staff }) => saveAdjustments(staff, await readJson(request, adjustmentsInput)));
