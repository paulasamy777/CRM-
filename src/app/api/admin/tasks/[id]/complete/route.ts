import { completeTask } from "@/server/overview";
import { staffRoute } from "@/server/route";

export const POST = staffRoute<{ id: string }>("today.view", async ({ staff, params }) => completeTask(staff, params.id));
