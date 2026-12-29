import { reviewBooking } from "@/server/my-bookings";
import { familyRoute } from "@/server/route";

export const GET = familyRoute<{ id: string }>(async ({ family, params }) => reviewBooking(family, params.id));
