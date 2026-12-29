import { signUp } from "@/server/family-session";
import { signUpInput } from "@/server/inputs";
import { clientIp, publicRoute, readJson } from "@/server/route";

export const POST = publicRoute(async ({ request }) => signUp(await readJson(request, signUpInput), clientIp(request)));
