import { notFound } from "@/server/errors";
import { publicRoute } from "@/server/route";

/** An address the API does not have gets an answer in the same shape as every other error. */
const nothingHere = publicRoute(async () => {
  throw notFound("this address");
});
export { nothingHere as DELETE, nothingHere as GET, nothingHere as PATCH, nothingHere as POST, nothingHere as PUT };
