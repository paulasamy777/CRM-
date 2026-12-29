import { listDocuments } from "@/server/documents";
import { toListParams } from "@/server/list";
import { staffRoute } from "@/server/route";

export const GET = staffRoute("documents.review", async ({ request, staff }) => listDocuments(staff, toListParams(request)));
