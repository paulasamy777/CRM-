import { documentQueue } from "@/server/documents";
import { staffRoute } from "@/server/route";

export const GET = staffRoute("documents.review", async ({ staff }) => documentQueue(staff));
