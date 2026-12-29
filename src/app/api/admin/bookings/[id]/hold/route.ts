import { extendHold } from "@/server/bookings";
import { holdInput } from "@/server/inputs";
import { readJson, staffRoute } from "@/server/route";

export const POST = staffRoute<{ id: string }>("bookings.manage", async ({ request, staff, params }) => extendHold(staff, params.id, await readJson(request, holdInput)));
