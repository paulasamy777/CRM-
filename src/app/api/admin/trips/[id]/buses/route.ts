import { unitsInput } from "@/server/inputs";
import { addUnits, getBoard } from "@/server/logistics";
import { readJson, staffRoute } from "@/server/route";

export const GET = staffRoute<{ id: string }>("logistics.view", async ({ staff, params }) => getBoard(staff, "buses", params.id));
export const POST = staffRoute<{ id: string }>("logistics.manage", async ({ request, staff, params }) => addUnits(staff, "buses", params.id, await readJson(request, unitsInput)));
