import { reasonInput } from "@/server/inputs";
import { readJson, staffRoute } from "@/server/route";
import { resolveIssue } from "@/server/staff-payments";

export const POST = staffRoute<{ id: string }>("payments.record", async ({ request, staff, params }) => resolveIssue(staff, params.id, (await readJson(request, reasonInput)).reason));
