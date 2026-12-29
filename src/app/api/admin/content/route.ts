import { getContent, saveContent } from "@/server/content";
import { contentInput } from "@/server/inputs";
import { readJson, staffRoute } from "@/server/route";

export const GET = staffRoute("content.manage", async () => getContent());
export const PATCH = staffRoute("content.manage", async ({ request, staff }) => saveContent(staff, await readJson(request, contentInput)));
