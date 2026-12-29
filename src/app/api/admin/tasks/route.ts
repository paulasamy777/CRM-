import { getTasks } from "@/server/overview";
import { staffRoute } from "@/server/route";

export const GET = staffRoute("today.view", async ({ request, staff }) => getTasks(staff, new URL(request.url).searchParams.get("scope") === "everyone" ? "everyone" : "mine"));
