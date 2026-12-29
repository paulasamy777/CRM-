import { memberInput } from "@/server/inputs";
import { readJson, staffRoute } from "@/server/route";
import { saveMember } from "@/server/team";

export const PATCH = staffRoute<{ id: string }>("team.manage", async ({ request, staff, params }) => saveMember(staff, params.id, await readJson(request, memberInput)));
