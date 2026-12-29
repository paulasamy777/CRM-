import { reminderInput } from "@/server/inputs";
import { previewReminder } from "@/server/reminders";
import { readJson, staffRoute } from "@/server/route";

export const POST = staffRoute("bookings.manage", async ({ request, staff }) => previewReminder(staff, await readJson(request, reminderInput)));
