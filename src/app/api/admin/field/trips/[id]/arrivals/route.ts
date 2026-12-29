import { arrivalInputSchema } from "@/lib/api/schemas/field";
import { listArrivals, sendArrival } from "@/server/field";
import { readJson, staffRoute } from "@/server/route";

type Params = { id: string };

export const GET = staffRoute<Params>("field.use", ({ staff, params }) => listArrivals(staff, params.id));
export const POST = staffRoute<Params>("field.use", async ({ request, staff, params }) => sendArrival(staff, params.id, await readJson(request, arrivalInputSchema)));
