import { paymentInput } from "@/server/inputs";
import { keyOf } from "@/server/once";
import { readJson, staffRoute } from "@/server/route";
import { recordPayment } from "@/server/staff-payments";

export const POST = staffRoute<{ id: string }>("payments.record", async ({ request, staff, params }) => recordPayment(staff, params.id, await readJson(request, paymentInput), keyOf(request)));
