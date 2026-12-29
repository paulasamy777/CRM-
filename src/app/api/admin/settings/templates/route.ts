import { staffRoute } from "@/server/route";
import { listTemplates } from "@/server/settings";

export const GET = staffRoute("settings.manage", async () => listTemplates());
