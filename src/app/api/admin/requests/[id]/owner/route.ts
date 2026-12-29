import { ownerInput } from "@/server/inputs";
import { assignRequest } from "@/server/requests";
import { readJson, staffRoute } from "@/server/route";

export const PUT = staffRoute<{ id: string }>("requests.manage", async ({ request, staff, params }) => assignRequest(staff, params.id, await readJson(request, ownerInput)));
