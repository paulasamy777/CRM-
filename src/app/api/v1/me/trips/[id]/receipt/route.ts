import { myReceipt } from "@/server/my-bookings";
import { familyRoute } from "@/server/route";

export const GET = familyRoute<{ id: string }>(({ family, params }) => myReceipt(family, params.id));
