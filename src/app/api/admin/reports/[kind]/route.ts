import { REPORT_KINDS } from "@/lib/api/schemas/report";
import { notFound } from "@/server/errors";
import { readList } from "@/server/list";
import { getReport } from "@/server/reports";
import { staffRoute } from "@/server/route";

export const GET = staffRoute<{ kind: string }>("reports.view", async ({ request, staff, params }) => {
  const kind = REPORT_KINDS.find((item) => item === params.kind);
  if (!kind) throw notFound("this report");
  return getReport(staff, kind, readList(request));
});
