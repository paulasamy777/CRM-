import { openFile } from "@/server/files";
import { publicRoute } from "@/server/route";

/** Photos for everyone, and private files with a signed link. */
export const GET = publicRoute<{ id: string }>(({ request, params }) => openFile(params.id, new URL(request.url).searchParams));
