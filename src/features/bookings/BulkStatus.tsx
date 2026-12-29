"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ChevronDown } from "lucide-react";
import { useState } from "react";
import type { Selection } from "@/components/data-table";
import { Button, Menu, MenuItem, ReasonDialog, toast } from "@/components/ui";
import { api, getErrorMessage } from "@/lib/api";
import type { BookingRow, BookingStatus } from "@/lib/api/schemas/booking";
import { queryKeys } from "@/lib/query/keys";

export const STATUS_ACTIONS: Record<BookingStatus, string> = { held: "Hold the seat again", expired: "End the hold", confirmed: "Confirm", cancelled: "Cancel" };

/** Only what the server allows for every chosen row. Cancelling is never here, because each one needs its own refund decision. */
export function commonStatuses(rows: readonly Pick<BookingRow, "allowedStatuses">[]): BookingStatus[] {
  const [first, ...rest] = rows;
  return (first?.allowedStatuses ?? []).filter((status) => status !== "cancelled" && rest.every((row) => row.allowedStatuses.includes(status)));
}

export function BulkStatus({ selection }: { selection: Selection<BookingRow> }) {
  const queryClient = useQueryClient();
  const [status, setStatus] = useState<BookingStatus | null>(null);
  const change = useMutation({
    mutationFn: (reason: string) => api.bookings.bulkStatus({ target: selection.target, status: status!, reason }),
    onSuccess: ({ done, failed }) => {
      setStatus(null);
      void queryClient.invalidateQueries({ queryKey: queryKeys.bookings.all });
      if (failed.length) {
        toast.error(`${done.length} changed, ${failed.length} not changed`, { description: failed.map((item) => `${item.name}: ${item.reason}`).join(". "), duration: 12_000 });
        selection.keep(failed.map((item) => item.id));
      } else {
        toast.success(done.length === 1 ? "1 booking changed" : `${done.length} bookings changed`);
        selection.clear();
      }
    },
  });
  const choices = selection.isAll ? [] : commonStatuses(selection.rows);
  if (choices.length === 0) return null;
  return (
    <>
      <Menu
        trigger={
          <Button size="sm">
            Change status <ChevronDown />
          </Button>
        }
      >
        {choices.map((choice) => (
          <MenuItem key={choice} onSelect={() => setStatus(choice)}>
            {STATUS_ACTIONS[choice]}
          </MenuItem>
        ))}
      </Menu>
      <ReasonDialog
        open={status !== null}
        onOpenChange={(open) => !open && setStatus(null)}
        title={status ? `${STATUS_ACTIONS[status]}: ${selection.count === 1 ? "1 booking" : `${selection.count} bookings`}` : ""}
        description={status === "expired" ? "The seats go back on sale." : "The seats are kept for 12 more hours, if the trip still has room."}
        confirmLabel={status ? STATUS_ACTIONS[status] : ""}
        pending={change.isPending}
        error={change.isError ? getErrorMessage(change.error) : undefined}
        onConfirm={(reason) => change.mutate(reason)}
      />
    </>
  );
}
