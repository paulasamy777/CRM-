import { sendEmailCode } from "@/server/family-session";
import { familyRoute } from "@/server/route";

export const POST = familyRoute(async ({ family }) => sendEmailCode(family));
