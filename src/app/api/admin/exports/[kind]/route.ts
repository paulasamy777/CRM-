import { invalid } from "@/server/errors";
import { makeExport } from "@/server/exports";
import { exportInput, exportQueryInput } from "@/server/inputs";
import { toListParams } from "@/server/list";
import { readJson, staffRoute } from "@/server/route";

type Params = { kind: string };

/** The whole list, with the search, filters and columns of the screen in the address. */
export const GET = staffRoute<Params>("exports.run", async ({ request, staff, params }) => {
  const { filters = {}, ...list } = toListParams(request);
  const { format = [], columns, ...rest } = filters;
  const chosen = exportQueryInput.safeParse({ format: format[0] });
  if (!chosen.success) throw invalid("Choose Excel, PDF or ZIP.");
  return makeExport(staff, params.kind, { format: chosen.data.format, columns, params: { ...list, filters: rest } });
});

/** Only the rows that were ticked. */
export const POST = staffRoute<Params>("exports.run", async ({ request, staff, params }) => makeExport(staff, params.kind, await readJson(request, exportInput)));
