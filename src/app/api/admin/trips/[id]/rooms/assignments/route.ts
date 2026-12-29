import { moveInput } from "@/server/inputs";
import { movePeople } from "@/server/logistics";
import { readJson, staffRoute } from "@/server/route";

export const PUT = staffRoute<{ id: string }>("logistics.manage", async ({ request, staff, params }) => movePeople(staff, "rooms", params.id, await readJson(request, moveInput)));
