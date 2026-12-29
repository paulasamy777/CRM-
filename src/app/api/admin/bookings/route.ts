import { listBookings } from "@/server/bookings";
import { toListParams } from "@/server/list";
import { staffRoute } from "@/server/route";

export const GET = staffRoute("bookings.view", async ({ request, staff }) => listBookings(staff, toListParams(request)));
