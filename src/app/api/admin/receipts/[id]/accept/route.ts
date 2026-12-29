import { keyOf } from "@/server/once";
import { staffRoute } from "@/server/route";
import { acceptReceipt } from "@/server/staff-payments";

export const POST = staffRoute<{ id: string }>("payments.record", async ({ request, staff, params }) => acceptReceipt(staff, params.id, keyOf(request)));
