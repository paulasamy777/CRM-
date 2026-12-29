import { reasonInput } from "@/server/inputs";
import { readJson, staffRoute } from "@/server/route";
import { rejectReceipt } from "@/server/staff-payments";

export const POST = staffRoute<{ id: string }>("payments.record", async ({ request, staff, params }) => rejectReceipt(staff, params.id, (await readJson(request, reasonInput)).reason));
