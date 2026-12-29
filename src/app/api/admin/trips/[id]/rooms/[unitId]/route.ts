import { unitInput } from "@/server/inputs";
import { removeUnit, saveUnit } from "@/server/logistics";
import { readJson, staffRoute } from "@/server/route";

type Params = { id: string; unitId: string };
export const PATCH = staffRoute<Params>("logistics.manage", async ({ request, staff, params }) => saveUnit(staff, "rooms", params.id, params.unitId, await readJson(request, unitInput)));
export const DELETE = staffRoute<Params>("logistics.manage", async ({ staff, params }) => removeUnit(staff, "rooms", params.id, params.unitId));
