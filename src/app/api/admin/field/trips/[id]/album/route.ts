import { addPhoto, listAlbum } from "@/server/field";
import { staffRoute } from "@/server/route";

type Params = { id: string };

export const GET = staffRoute<Params>("field.use", ({ staff, params }) => listAlbum(staff, params.id));
export const POST = staffRoute<Params>("field.use", ({ request, staff, params }) => addPhoto(staff, params.id, request));
