import { fieldTrips } from "@/server/field";
import { staffRoute } from "@/server/route";

export const GET = staffRoute("field.use", ({ staff }) => fieldTrips(staff));
