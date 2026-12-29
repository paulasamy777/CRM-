import { staffRoute } from "@/server/route";
import { tripPairs } from "@/server/trips";

export const GET = staffRoute<{ id: string }>("trips.view", async ({ staff, params }) => tripPairs(staff, params.id));
