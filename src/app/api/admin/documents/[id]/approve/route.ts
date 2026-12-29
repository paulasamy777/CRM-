import { reviewDocument } from "@/server/documents";
import { versionInput } from "@/server/inputs";
import { readJson, staffRoute } from "@/server/route";

export const POST = staffRoute<{ id: string }>("documents.review", async ({ request, staff, params }) => reviewDocument(staff, params.id, (await readJson(request, versionInput)).version, null));
