import { sendSetupCode } from "@/server/family-session";
import { setupCodeInput } from "@/server/inputs";
import { clientIp, publicRoute, readJson } from "@/server/route";

export const POST = publicRoute(async ({ request }) => sendSetupCode((await readJson(request, setupCodeInput)).phone, clientIp(request)));
