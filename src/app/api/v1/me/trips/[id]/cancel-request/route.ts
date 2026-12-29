import { requestCancellation } from "@/server/cancellations";
import { cancelRequestInput } from "@/server/inputs";
import { familyRoute, readJson } from "@/server/route";

export const POST = familyRoute<{ id: string }>(async ({ family, params, request }) => requestCancellation(family, params.id, (await readJson(request, cancelRequestInput)).reason));
