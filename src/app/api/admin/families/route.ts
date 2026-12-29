import { listFamilies } from "@/server/families";
import { toListParams } from "@/server/list";
import { staffRoute } from "@/server/route";

export const GET = staffRoute("families.view", async ({ request }) => listFamilies(toListParams(request)));
