import { removePhoto, tagPhoto } from "@/server/field";
import { tagsInput } from "@/server/inputs";
import { readJson, staffRoute } from "@/server/route";

type Params = { id: string; photoId: string };

/** Who can be recognised in the photo. */
export const PATCH = staffRoute<Params>("field.use", async ({ request, staff, params }) => tagPhoto(staff, params.id, params.photoId, (await readJson(request, tagsInput)).bookingIds));
export const DELETE = staffRoute<Params>("field.use", ({ staff, params }) => removePhoto(staff, params.id, params.photoId));
