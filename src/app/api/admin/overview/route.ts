import { readList } from "@/server/list";
import { getOverview } from "@/server/overview";
import { staffRoute } from "@/server/route";

export const GET = staffRoute("today.view", async ({ request, staff }) => getOverview(staff, readList(request)));
