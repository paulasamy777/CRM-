import { publicEstimates } from "@/server/requests";
import { publicRoute } from "@/server/route";

export const GET = publicRoute(async () => publicEstimates());
