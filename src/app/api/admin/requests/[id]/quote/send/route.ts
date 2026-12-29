import { quoteInput } from "@/server/inputs";
import { sendQuote } from "@/server/requests";
import { readJson, staffRoute } from "@/server/route";

export const POST = staffRoute<{ id: string }>("requests.manage", async ({ request, staff, params }) => sendQuote(staff, params.id, await readJson(request, quoteInput)));
