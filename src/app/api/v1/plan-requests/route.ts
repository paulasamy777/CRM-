import { planInput } from "@/server/inputs";
import { keyOf } from "@/server/once";
import { submitPlan } from "@/server/requests";
import { clientIp, publicRoute, readJson } from "@/server/route";

export const POST = publicRoute(async ({ request }) => submitPlan(await readJson(request, planInput), keyOf(request), clientIp(request)));
