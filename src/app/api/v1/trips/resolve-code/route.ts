import { schoolCodeInput } from "@/server/inputs";
import { resolveCode } from "@/server/public-trips";
import { clientIp, publicRoute, readJson } from "@/server/route";

export const POST = publicRoute(async ({ request }) => resolveCode((await readJson(request, schoolCodeInput)).code, clientIp(request)));
