import { requestOptions } from "@/server/requests";
import { staffRoute } from "@/server/route";

export const GET = staffRoute("requests.view", async () => requestOptions());
