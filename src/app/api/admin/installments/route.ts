import { toListParams } from "@/server/list";
import { staffRoute } from "@/server/route";
import { listInstallments } from "@/server/staff-payments";

export const GET = staffRoute("payments.view", async ({ request, staff }) => listInstallments(staff, toListParams(request)));
