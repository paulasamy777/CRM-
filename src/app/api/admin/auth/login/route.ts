import { signInInput } from "@/server/inputs";
import { clientIp, openRoute, readJson } from "@/server/route";
import { signIn } from "@/server/session";

export const POST = openRoute(async ({ request }) => new Response(null, { status: 204, headers: await signIn(await readJson(request, signInInput), clientIp(request)) }));
