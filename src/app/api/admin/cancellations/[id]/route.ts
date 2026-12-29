import { getCancellation } from "@/server/cancellations";
import { staffRoute } from "@/server/route";

export const GET = staffRoute<{ id: string }>("payments.view", async ({ staff, params }) => getCancellation(staff, params.id));
