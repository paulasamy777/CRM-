import { preferencesInput } from "@/server/inputs";
import { readJson, staffRoute } from "@/server/route";
import { savePreferences } from "@/server/session";

export const PATCH = staffRoute(null, async ({ request, staff }) => savePreferences(staff, await readJson(request, preferencesInput)));
