import { reviewDocument } from "@/server/documents";
import { rejectInput } from "@/server/inputs";
import { readJson, staffRoute } from "@/server/route";

export const POST = staffRoute<{ id: string }>("documents.review", async ({ request, staff, params }) => {
  const { version, ...rejection } = await readJson(request, rejectInput);
  return reviewDocument(staff, params.id, version, rejection);
});
