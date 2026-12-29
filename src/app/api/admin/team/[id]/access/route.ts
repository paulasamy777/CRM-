import { accessInput } from "@/server/inputs";
import { readJson, staffRoute } from "@/server/route";
import { setMemberActive } from "@/server/team";

export const PUT = staffRoute<{ id: string }>("team.manage", async ({ request, staff, params }) => setMemberActive(staff, params.id, await readJson(request, accessInput)));
