import { approveMany } from "@/server/documents";
import { approveManyInput } from "@/server/inputs";
import { readJson, staffRoute } from "@/server/route";

export const POST = staffRoute("documents.review", async ({ request, staff }) => approveMany(staff, (await readJson(request, approveManyInput)).ids));
