import { forgotStaffInput } from "@/server/inputs";
import { clientIp, openRoute, readJson } from "@/server/route";
import { forgotPassword } from "@/server/session";

export const POST = openRoute(async ({ request }) => forgotPassword((await readJson(request, forgotStaffInput)).email, clientIp(request)));
