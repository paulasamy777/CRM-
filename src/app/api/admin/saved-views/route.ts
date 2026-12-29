import { viewInput } from "@/server/inputs";
import { readJson, staffRoute } from "@/server/route";
import { createView, listViews } from "@/server/saved-views";

export const GET = staffRoute(null, async ({ request, staff }) => listViews(staff, new URL(request.url).searchParams.get("table") ?? ""));
export const POST = staffRoute(null, async ({ request, staff }) => createView(staff, await readJson(request, viewInput)));
