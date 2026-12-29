import { viewSaveInput } from "@/server/inputs";
import { readJson, staffRoute } from "@/server/route";
import { removeView, saveView } from "@/server/saved-views";

export const PATCH = staffRoute<{ id: string }>(null, async ({ request, staff, params }) => saveView(staff, params.id, await readJson(request, viewSaveInput)));
export const DELETE = staffRoute<{ id: string }>(null, async ({ staff, params }) => removeView(staff, params.id));
