import { roomPickInput } from "@/server/inputs";
import { pickFriend } from "@/server/rooms";
import { familyRoute, readJson } from "@/server/route";

export const POST = familyRoute(async ({ family, request }) => pickFriend(family, await readJson(request, roomPickInput)));
