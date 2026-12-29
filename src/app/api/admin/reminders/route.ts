import { reminderInput } from "@/server/inputs";
import { keyOf } from "@/server/once";
import { sendReminder } from "@/server/reminders";
import { readJson, staffRoute } from "@/server/route";

export const POST = staffRoute("bookings.manage", async ({ request, staff }) => sendReminder(staff, await readJson(request, reminderInput), keyOf(request)));
