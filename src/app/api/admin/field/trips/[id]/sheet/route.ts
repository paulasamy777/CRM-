import { tripSheet } from "@/server/field";
import { staffRoute } from "@/server/route";

/** The PDF itself, so the phone can keep it for later (OFF-12). */
export const GET = staffRoute<{ id: string }>("field.use", async ({ staff, params }) => new Response(new Uint8Array(await tripSheet(staff, params.id)), { headers: { "Content-Type": "application/pdf", "Content-Disposition": 'inline; filename="trip-sheet.pdf"', "Cache-Control": "private, no-store" } }));
