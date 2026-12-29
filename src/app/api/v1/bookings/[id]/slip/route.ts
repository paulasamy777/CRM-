import { slipInput } from "@/server/inputs";
import { signSlip } from "@/server/my-bookings";
import { familyRoute, readJson } from "@/server/route";

export const POST = familyRoute<{ id: string }>(async ({ family, params, request }) => signSlip(family, params.id, await readJson(request, slipInput)));
