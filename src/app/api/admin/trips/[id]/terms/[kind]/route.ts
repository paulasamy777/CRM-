import { notFound } from "@/server/errors";
import { staffRoute } from "@/server/route";
import { termsUrl } from "@/server/trips";

export const GET = staffRoute<{ id: string; kind: string }>("trips.view", async ({ staff, params }) => {
  if (params.kind !== "agency" && params.kind !== "school") throw notFound("this file");
  return termsUrl(staff, params.id, params.kind);
});
