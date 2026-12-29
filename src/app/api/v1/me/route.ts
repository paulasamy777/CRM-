import { saveAccount, toAccount } from "@/server/family-session";
import { accountInput } from "@/server/inputs";
import { familyRoute, readJson } from "@/server/route";

export const GET = familyRoute(async ({ family }) => toAccount(family));
export const PATCH = familyRoute(async ({ family, request }) => saveAccount(family, await readJson(request, accountInput)));
