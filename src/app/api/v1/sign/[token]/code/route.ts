import { sendSignCode } from "@/server/guardian";
import { clientIp, publicRoute } from "@/server/route";

export const POST = publicRoute<{ token: string }>(async ({ request, params }) => sendSignCode(params.token, clientIp(request)));
