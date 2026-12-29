import { refund } from "@/server/cancellations";
import { refundInput } from "@/server/inputs";
import { keyOf } from "@/server/once";
import { readJson, staffRoute } from "@/server/route";

export const POST = staffRoute("payments.refund", async ({ request, staff }) => refund(staff, await readJson(request, refundInput), keyOf(request)));
