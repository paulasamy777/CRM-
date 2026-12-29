import { uploadContentPhoto } from "@/server/content";
import { staffRoute } from "@/server/route";

export const POST = staffRoute("content.manage", async ({ request }) => uploadContentPhoto(request));
