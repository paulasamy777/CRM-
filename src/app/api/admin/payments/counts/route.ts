import { staffRoute } from "@/server/route";
import { paymentCounts } from "@/server/staff-payments";

export const GET = staffRoute("payments.view", async ({ staff }) => paymentCounts(staff));
