import { getDocument } from "@/server/documents";
import { staffRoute } from "@/server/route";

export const GET = staffRoute<{ id: string }>("documents.review", async ({ staff, params }) => getDocument(staff, params.id));
