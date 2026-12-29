import { getSite } from "@/server/public-trips";
import { publicRoute } from "@/server/route";

export const GET = publicRoute(async () => getSite());
