import { saveScans } from "@/server/field";
import { scansInput } from "@/server/inputs";
import { readJson, staffRoute } from "@/server/route";

/** A batch, also from a phone that was offline for hours. */
export const POST = staffRoute<{ id: string }>("field.use", async ({ request, staff, params }) => saveScans(staff, params.id, (await readJson(request, scansInput)).scans));
