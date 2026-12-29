import { notFound } from "@/server/errors";
import { tripSectionInputs, versionInput } from "@/server/inputs";
import { readJson, staffRoute } from "@/server/route";
import { saveTrip, setTripStatus } from "@/server/trips";

type Params = { id: string; part: string };
const ACTIONS = ["publish", "unpublish", "archive", "restore"] as const;

/** Saves one section, such as "basics". */
export const PATCH = staffRoute<Params>("trips.manage", async ({ request, staff, params }) => {
  const section = params.part as keyof typeof tripSectionInputs;
  if (!Object.hasOwn(tripSectionInputs, section)) throw notFound("this section");
  const { version, ...values } = await readJson(request, tripSectionInputs[section]);
  return saveTrip(staff, params.id, section, version, values);
});

/** Moves the trip on, such as "publish". */
export const POST = staffRoute<Params>("trips.manage", async ({ request, staff, params }) => {
  const action = ACTIONS.find((item) => item === params.part);
  if (!action) throw notFound("this action");
  return setTripStatus(staff, params.id, action, (await readJson(request, versionInput)).version);
});
