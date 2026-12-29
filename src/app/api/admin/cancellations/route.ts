import { listCancellations, openCancellation } from "@/server/cancellations";
import { cancellationInput } from "@/server/inputs";
import { toListParams } from "@/server/list";
import { readJson, staffRoute } from "@/server/route";

export const GET = staffRoute("payments.view", async ({ request, staff }) => listCancellations(staff, toListParams(request)));
export const POST = staffRoute("payments.refund", async ({ request, staff }) => {
  const { bookingId, reason } = await readJson(request, cancellationInput);
  return openCancellation(staff, bookingId, reason);
});
