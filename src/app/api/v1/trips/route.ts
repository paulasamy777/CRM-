import { listPublicTrips } from "@/server/public-trips";
import { publicRoute } from "@/server/route";

export const GET = publicRoute(async ({ request }) => listPublicTrips(new URL(request.url).searchParams.get("school")));
