import { photoConsentInput } from "@/server/inputs";
import { setPhotoConsent } from "@/server/my-bookings";
import { familyRoute, readJson } from "@/server/route";

export const PUT = familyRoute<{ id: string }>(async ({ request, family, params }) => setPhotoConsent(family, params.id, (await readJson(request, photoConsentInput)).consent));
