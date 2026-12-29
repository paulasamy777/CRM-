import { toListParams } from "@/server/list";
import { staffRoute } from "@/server/route";
import { listReceipts } from "@/server/staff-payments";

export const GET = staffRoute("payments.view", async ({ request, staff }) => listReceipts(staff, toListParams(request)));
