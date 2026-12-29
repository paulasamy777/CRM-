import { convertInput } from "@/server/inputs";
import { convertRequest } from "@/server/requests";
import { readJson, staffRoute } from "@/server/route";

export const POST = staffRoute<{ id: string }>("requests.manage", async ({ request, staff, params }) => convertRequest(staff, params.id, await readJson(request, convertInput)));
