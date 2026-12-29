import { savePassword } from "@/server/family-session";
import { newPasswordInput } from "@/server/inputs";
import { familyRoute, readJson } from "@/server/route";

export const POST = familyRoute(async ({ family, request }) => savePassword(family, await readJson(request, newPasswordInput)));
