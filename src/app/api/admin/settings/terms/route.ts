import { staffRoute } from "@/server/route";
import { getAgencyTerms, uploadAgencyTerms } from "@/server/settings";

export const GET = staffRoute("settings.manage", () => getAgencyTerms());
export const POST = staffRoute("settings.manage", ({ request, staff }) => uploadAgencyTerms(staff, request));
