import { staffRoute } from "@/server/route";
import { uploadSchoolTerms } from "@/server/trips";

export const POST = staffRoute<{ id: string }>("trips.manage", async ({ request, staff, params }) => uploadSchoolTerms(staff, params.id, request));
