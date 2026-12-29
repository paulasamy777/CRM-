import { auditPeople } from "@/server/audit";
import { staffRoute } from "@/server/route";

export const GET = staffRoute("audit.view", async () => auditPeople());
