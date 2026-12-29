import { setPasswordInput } from "@/server/inputs";
import { clientIp, openRoute, readJson } from "@/server/route";
import { setPassword } from "@/server/session";

export const POST = openRoute(async ({ request }) => setPassword(await readJson(request, setPasswordInput), clientIp(request)));
