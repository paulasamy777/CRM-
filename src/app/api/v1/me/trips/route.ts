import { myTrips } from "@/server/my-bookings";
import { familyRoute } from "@/server/route";

export const GET = familyRoute(async ({ family }) => myTrips(family));
