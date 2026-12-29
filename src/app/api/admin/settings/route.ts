import { settingsInput } from "@/server/inputs";
import { readJson, staffRoute } from "@/server/route";
import { getSettings, saveSettings } from "@/server/settings";

export const GET = staffRoute("settings.manage", async () => getSettings());
export const PATCH = staffRoute("settings.manage", async ({ request, staff }) => saveSettings(staff, await readJson(request, settingsInput)));
