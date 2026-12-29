import { bookingOptions } from "@/server/bookings";
import { staffRoute } from "@/server/route";

/** The trips and schools in the filters. Payments, ID review, rooms and buses use them too. */
export const GET = staffRoute(null, async ({ staff }) => bookingOptions(staff));
