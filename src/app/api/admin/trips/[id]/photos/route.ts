import { staffRoute } from "@/server/route";
import { uploadTripPhoto } from "@/server/trips";

export const POST = staffRoute<{ id: string }>("trips.manage", async ({ request, staff, params }) => uploadTripPhoto(staff, params.id, request));
