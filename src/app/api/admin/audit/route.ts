import { listAudit } from "@/server/audit";
import { staffRoute } from "@/server/route";

export const GET = staffRoute("audit.view", async ({ request, staff }) => listAudit(staff, request));
