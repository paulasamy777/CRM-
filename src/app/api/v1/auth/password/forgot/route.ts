import { forgotPassword } from "@/server/family-session";
import { forgotInput } from "@/server/inputs";
import { clientIp, publicRoute, readJson } from "@/server/route";

export const POST = publicRoute(async ({ request }) => forgotPassword((await readJson(request, forgotInput)).email, clientIp(request)));
