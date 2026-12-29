import { getRequest } from "@/server/requests";
import { staffRoute } from "@/server/route";

export const GET = staffRoute<{ id: string }>("requests.view", async ({ params }) => getRequest(params.id));
