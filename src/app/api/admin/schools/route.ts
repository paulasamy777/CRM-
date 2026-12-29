import { schoolInput } from "@/server/inputs";
import { toListParams } from "@/server/list";
import { readJson, staffRoute } from "@/server/route";
import { createSchool, listSchools } from "@/server/schools";

export const GET = staffRoute("schools.view", async ({ request }) => listSchools(toListParams(request)));
export const POST = staffRoute("directory.manage", async ({ request, staff }) => createSchool(staff, await readJson(request, schoolInput)));
