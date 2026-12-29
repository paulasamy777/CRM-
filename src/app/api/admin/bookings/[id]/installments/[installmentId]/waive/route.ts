import { reasonInput } from "@/server/inputs";
import { keyOf } from "@/server/once";
import { readJson, staffRoute } from "@/server/route";
import { waiveLateFee } from "@/server/staff-payments";

export const POST = staffRoute<{ id: string; installmentId: string }>("payments.waive", async ({ request, staff, params }) => waiveLateFee(staff, params.id, params.installmentId, (await readJson(request, reasonInput)).reason, keyOf(request)));
