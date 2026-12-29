import { finishTestCheckout, testCheckout } from "@/server/checkout";
import { publicRoute } from "@/server/route";

/** Stands in for the Paymob page while there are no keys. With real keys it does not exist. */
export const GET = publicRoute<{ id: string }>(async ({ params }) => testCheckout(params.id));
export const POST = publicRoute<{ id: string }>(async ({ request, params }) => finishTestCheckout(params.id, String((await request.formData()).get("result"))));
