import { tripInput } from "@/server/inputs";
import { toListParams } from "@/server/list";
import { readJson, staffRoute } from "@/server/route";
import { createTrip, listTrips } from "@/server/trips";

export const GET = staffRoute("trips.view", async ({ request, staff }) => listTrips(staff, toListParams(request)));
export const POST = staffRoute("trips.manage", async ({ request, staff }) => createTrip(staff, await readJson(request, tripInput)));
