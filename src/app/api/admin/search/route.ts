import { staffRoute } from "@/server/route";
import { search } from "@/server/search";

export const GET = staffRoute(null, async ({ request, staff }) => search(staff, (new URL(request.url).searchParams.get("q") ?? "").slice(0, 100)));
