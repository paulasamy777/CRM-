import { getPublicTrip } from "@/server/public-trips";
import { publicRoute } from "@/server/route";

export const GET = publicRoute<{ slug: string }>(async ({ params }) => getPublicTrip(params.slug));
