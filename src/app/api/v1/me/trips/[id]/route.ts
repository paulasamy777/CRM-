import { myBooking } from "@/server/my-bookings";
import { familyRoute } from "@/server/route";

export const GET = familyRoute<{ id: string }>(async ({ family, params }) => myBooking(family, params.id));
