import { stageInput } from "@/server/inputs";
import { setStage } from "@/server/requests";
import { readJson, staffRoute } from "@/server/route";

export const POST = staffRoute<{ id: string }>("requests.manage", async ({ request, staff, params }) => setStage(staff, params.id, await readJson(request, stageInput)));
