import { paymobCallback, returnToWebsite } from "@/server/checkout";
import { invalid } from "@/server/errors";
import { publicRoute } from "@/server/route";

/** Paymob, by way of the shared Ticket Tribe route (PAY-10). The signature over the transaction is the proof. */
export const POST = publicRoute(async ({ request }) => {
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object") throw invalid("Send this as JSON.");
  return paymobCallback(body, new URL(request.url).searchParams.get("hmac") ?? "");
});

/** The browser on its way back from Paymob. */
export const GET = publicRoute(async ({ request }) => returnToWebsite(new URL(request.url).searchParams));
