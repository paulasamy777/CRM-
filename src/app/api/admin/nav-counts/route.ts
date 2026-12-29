import { navCounts } from "@/server/overview";
import { staffRoute } from "@/server/route";

export const GET = staffRoute(null, async ({ staff }) => navCounts(staff));
