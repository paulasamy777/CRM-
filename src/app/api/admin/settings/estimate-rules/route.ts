import { ruleInput } from "@/server/inputs";
import { readJson, staffRoute } from "@/server/route";
import { createRule, getEstimates } from "@/server/settings";

export const GET = staffRoute("settings.manage", async () => getEstimates());
export const POST = staffRoute("settings.manage", async ({ request, staff }) => createRule(staff, await readJson(request, ruleInput)));
