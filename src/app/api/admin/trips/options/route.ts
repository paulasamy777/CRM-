import { staffRoute } from "@/server/route";
import { tripOptions } from "@/server/trips";

export const GET = staffRoute("trips.view", async () => tripOptions());
