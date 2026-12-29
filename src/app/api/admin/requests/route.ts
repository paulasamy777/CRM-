import { leadInput } from "@/server/inputs";
import { toListParams } from "@/server/list";
import { createLead, listRequests } from "@/server/requests";
import { readJson, staffRoute } from "@/server/route";

export const GET = staffRoute("requests.view", async ({ request }) => listRequests(toListParams(request)));
export const POST = staffRoute("requests.manage", async ({ request, staff }) => createLead(staff, await readJson(request, leadInput)));
