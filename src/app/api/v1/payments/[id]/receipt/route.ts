import { familyRoute } from "@/server/route";
import { sendReceipt } from "@/server/staff-payments";

export const POST = familyRoute<{ id: string }>(async ({ family, params, request }) => sendReceipt(family, params.id, request));
