import { bookingInput } from "@/server/inputs";
import { createBooking } from "@/server/my-bookings";
import { familyRoute, readJson } from "@/server/route";

export const POST = familyRoute(async ({ family, request }) => createBooking(family, await readJson(request, bookingInput)));
