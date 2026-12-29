import { toListParams } from "@/server/list";
import { staffRoute } from "@/server/route";
import { listIssues } from "@/server/staff-payments";

export const GET = staffRoute("payments.view", async ({ request, staff }) => listIssues(staff, toListParams(request)));
