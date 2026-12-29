import { confirmEmail } from "@/server/family-session";
import { codeInput } from "@/server/inputs";
import { familyRoute, readJson } from "@/server/route";

export const POST = familyRoute(async ({ family, request }) => confirmEmail(family, (await readJson(request, codeInput)).code));
