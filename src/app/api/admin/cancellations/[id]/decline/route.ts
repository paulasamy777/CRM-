import { declineCancellation } from "@/server/cancellations";
import { declineInput } from "@/server/inputs";
import { readJson, staffRoute } from "@/server/route";

export const POST = staffRoute<{ id: string }>("payments.refund", async ({ request, staff, params }) => declineCancellation(staff, params.id, await readJson(request, declineInput)));
