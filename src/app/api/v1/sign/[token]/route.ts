import { signAsGuardian, signSession } from "@/server/guardian";
import { guardianInput } from "@/server/inputs";
import { clientIp, publicRoute, readJson } from "@/server/route";

export const GET = publicRoute<{ token: string }>(async ({ params }) => signSession(params.token));
export const POST = publicRoute<{ token: string }>(async ({ request, params }) => signAsGuardian(params.token, await readJson(request, guardianInput), clientIp(request)));
