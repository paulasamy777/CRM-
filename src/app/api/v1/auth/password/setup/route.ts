import { setupPassword } from "@/server/family-session";
import { setupInput } from "@/server/inputs";
import { clientIp, publicRoute, readJson } from "@/server/route";

export const POST = publicRoute(async ({ request }) => setupPassword(await readJson(request, setupInput), clientIp(request)));
