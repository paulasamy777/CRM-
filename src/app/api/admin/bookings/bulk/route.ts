import { changeStatuses } from "@/server/bookings";
import { bulkBookingsInput } from "@/server/inputs";
import { readJson, staffRoute } from "@/server/route";

export const POST = staffRoute("bookings.manage", async ({ request, staff }) => changeStatuses(staff, await readJson(request, bulkBookingsInput)));
