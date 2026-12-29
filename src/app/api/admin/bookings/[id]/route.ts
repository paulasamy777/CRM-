import { editBooking, getBooking, saveDietary } from "@/server/bookings";
import { bookingPatchInput } from "@/server/inputs";
import { readJson, staffRoute } from "@/server/route";

export const GET = staffRoute<{ id: string }>("bookings.view", async ({ staff, params }) => getBooking(staff, params.id));
export const PATCH = staffRoute<{ id: string }>("bookings.manage", async ({ request, staff, params }) => {
  const input = await readJson(request, bookingPatchInput);
  return "version" in input ? editBooking(staff, params.id, input) : saveDietary(staff, params.id, input.dietary);
});
