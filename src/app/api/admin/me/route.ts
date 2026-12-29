import { staffRoute } from "@/server/route";
import { toSession } from "@/server/session";

export const GET = staffRoute(null, async ({ staff }) => toSession(staff));
