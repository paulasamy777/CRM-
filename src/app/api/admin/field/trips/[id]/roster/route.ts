import { getRoster } from "@/server/field";
import { staffRoute } from "@/server/route";

export const GET = staffRoute<{ id: string }>("field.use", ({ staff, params }) => getRoster(staff, params.id));
