import type { Metadata } from "next";
import { DateRangeChip } from "@/components/date-range";
import { PageBody, PageHeader } from "@/components/shell/PageHeader";
import { greeting } from "@/features/today/due";
import { Charts, Kpis } from "@/features/today/Figures";
import { TaskList } from "@/features/today/TaskList";
import { requirePermission } from "@/lib/auth/guard";
import { cairoDate, formatWeekday } from "@/lib/dates";

export const metadata: Metadata = { title: "Today" };

export default async function TodayPage() {
  const { user } = await requirePermission("today.view");
  const now = new Date();
  return (
    <>
      <PageHeader title={`${greeting(now)}, ${user.name.split(" ")[0]}`} description={formatWeekday(cairoDate(now))} badge={<DateRangeChip />} />
      <PageBody className="flex flex-col gap-8">
        <Kpis />
        <TaskList />
        <Charts />
      </PageBody>
    </>
  );
}
