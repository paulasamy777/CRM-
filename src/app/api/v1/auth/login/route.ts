import { signIn } from "@/server/family-session";
import { familySignInInput } from "@/server/inputs";
import { clientIp, publicRoute, readJson } from "@/server/route";

export const POST = publicRoute(async ({ request }) => signIn(await readJson(request, familySignInInput), clientIp(request)));
