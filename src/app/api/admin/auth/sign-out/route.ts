import { staffRoute } from "@/server/route";
import { signOut } from "@/server/session";

export const POST = staffRoute(null, async ({ staff }) => new Response(null, { status: 204, headers: await signOut(staff) }));
