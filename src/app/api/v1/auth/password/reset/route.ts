import { resetPassword } from "@/server/family-session";
import { resetInput } from "@/server/inputs";
import { clientIp, publicRoute, readJson } from "@/server/route";

export const POST = publicRoute(async ({ request }) => resetPassword(await readJson(request, resetInput), clientIp(request)));
