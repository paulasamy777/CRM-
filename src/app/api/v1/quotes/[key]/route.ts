import { answerInput } from "@/server/inputs";
import { answerQuote, openQuote } from "@/server/requests";
import { clientIp, publicRoute, readJson } from "@/server/route";

export const GET = publicRoute<{ key: string }>(async ({ params }) => openQuote(params.key));
export const POST = publicRoute<{ key: string }>(async ({ request, params }) => answerQuote(params.key, await readJson(request, answerInput), clientIp(request)));
