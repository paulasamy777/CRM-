import { addNote } from "@/server/bookings";
import { noteInput } from "@/server/inputs";
import { readJson, staffRoute } from "@/server/route";

export const POST = staffRoute<{ id: string }>("bookings.manage", async ({ request, staff, params }) => addNote(staff, params.id, (await readJson(request, noteInput)).text));
