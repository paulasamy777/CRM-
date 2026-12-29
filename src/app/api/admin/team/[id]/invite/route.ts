import { staffRoute } from "@/server/route";
import { resendInvite } from "@/server/team";

export const POST = staffRoute<{ id: string }>("team.manage", async ({ staff, params }) => resendInvite(staff, params.id));
