import { staffRoute } from "@/server/route";
import { getTrip } from "@/server/trips";

export const GET = staffRoute<{ id: string }>("trips.view", async ({ staff, params }) => getTrip(staff, params.id));
