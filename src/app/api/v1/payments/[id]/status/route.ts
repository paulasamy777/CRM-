import { paymentStatus } from "@/server/checkout";
import { familyRoute } from "@/server/route";

export const GET = familyRoute<{ id: string }>(async ({ family, params }) => paymentStatus(family, params.id));
