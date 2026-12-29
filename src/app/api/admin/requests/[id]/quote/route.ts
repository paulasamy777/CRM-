import { quoteInput } from "@/server/inputs";
import { saveQuote } from "@/server/requests";
import { readJson, staffRoute } from "@/server/route";

export const PUT = staffRoute<{ id: string }>("requests.manage", async ({ request, staff, params }) => saveQuote(staff, params.id, await readJson(request, quoteInput)));
