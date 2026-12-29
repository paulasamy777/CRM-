import { payBooking } from "@/server/checkout";
import { payInput } from "@/server/inputs";
import { keyOf } from "@/server/once";
import { familyRoute, readJson } from "@/server/route";

export const POST = familyRoute<{ id: string }>(async ({ family, params, request }) => payBooking(family, params.id, (await readJson(request, payInput)).settle, keyOf(request)));
