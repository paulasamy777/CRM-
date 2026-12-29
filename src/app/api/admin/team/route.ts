import { inviteInput } from "@/server/inputs";
import { readJson, staffRoute } from "@/server/route";
import { getTeam, inviteMember } from "@/server/team";

export const GET = staffRoute("team.manage", async ({ staff }) => getTeam(staff));
export const POST = staffRoute("team.manage", async ({ request, staff }) => inviteMember(staff, await readJson(request, inviteInput)));
