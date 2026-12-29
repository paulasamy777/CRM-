import { myMoments } from "@/server/my-bookings";
import { familyRoute } from "@/server/route";

export const GET = familyRoute<{ id: string }>(({ family, params }) => myMoments(family, params.id));
