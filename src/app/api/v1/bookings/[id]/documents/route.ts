import { uploadDocument } from "@/server/documents";
import { familyRoute } from "@/server/route";

/** The form says which traveller it is for. */
export const POST = familyRoute(async ({ family, request }) => uploadDocument(family, request));
