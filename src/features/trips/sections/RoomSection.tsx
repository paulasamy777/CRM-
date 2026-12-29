"use client";

import { Lock } from "lucide-react";
import { useState } from "react";
import { SettingForm, SettingGroup, SettingRow, SettingsPage, SettingSwitch } from "@/components/settings";
import { Button, Chip, ConfirmDialog, DateTimeInput, NumberInput, toast } from "@/components/ui";
import { getErrorMessage } from "@/lib/api";
import type { Trip } from "@/lib/api/schemas/trip";
import { cairoDate, formatDate, formatDateTime } from "@/lib/dates";
import { useNow } from "@/lib/useNow";
import { useTrip } from "../useTrip";
import { Pairs } from "./Pairs";

function pickState({ opensAt, closesAt, closedByStaff }: Trip["room"], now: Date): { label: string; text: string; state: "open" | "before" | "stopped" | "over" } | null {
  if (!opensAt || !closesAt) return null;
  if (new Date(closesAt) <= now) return { label: "Closed", text: `Since ${formatDateTime(closesAt)}`, state: "over" };
  if (closedByStaff) return { label: "Closed", text: "Closed by staff", state: "stopped" };
  if (new Date(opensAt) > now) return { label: "Not open yet", text: `Opens ${formatDateTime(opensAt)}`, state: "before" };
  return { label: "Open", text: `Until ${formatDateTime(closesAt)}`, state: "open" };
}

export function RoomSection() {
  const { trip, save, canEdit, reload } = useTrip();
  const { room, basics } = trip;
  const picks = pickState(room, useNow());
  const [closing, setClosing] = useState(false);
  const [pending, setPending] = useState(false);

  const setClosed = async (closedByStaff: boolean) => {
    setPending(true);
    try {
      await save("room", { closedByStaff });
      toast.success(closedByStaff ? "Room picks closed" : "Room picks are open again");
      setClosing(false);
    } catch (error) {
      toast.error(getErrorMessage(error));
    } finally {
      setPending(false);
    }
  };

  return (
    <SettingsPage readOnly={!canEdit}>
      <SettingGroup title="Room with a friend" description="After booking, students pick a friend on this trip in My trips. A pair counts when both pick each other.">
        <SettingSwitch label="Let students pick" checked={room.enabled} onChange={(enabled) => save("room", { enabled })} />
        {room.enabled ? (
          <>
            {picks ? (
              <SettingRow
                label="Picks"
                value={
                  <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <Chip tone={picks.state === "open" ? "success" : "neutral"}>{picks.label}</Chip>
                    <span className="text-sm">{picks.text}</span>
                  </span>
                }
                action={
                  !canEdit ? null : picks.state === "stopped" ? (
                    <Button size="sm" loading={pending} onClick={() => void setClosed(false)}>
                      Open again
                    </Button>
                  ) : picks.state === "open" ? (
                    <Button size="sm" variant="danger" icon={<Lock />} onClick={() => setClosing(true)}>
                      Close now
                    </Button>
                  ) : null
                }
              />
            ) : null}
            <SettingRow label="Pick window" value={picks ? `${formatDateTime(room.opensAt!)}\nto ${formatDateTime(room.closesAt!)}` : null}>
              <SettingForm
                initial={{ opensAt: room.opensAt, closesAt: room.closesAt }}
                check={({ opensAt, closesAt }) => ({
                  opensAt: opensAt ? undefined : "Pick a day and time",
                  closesAt: !closesAt
                    ? "Pick a day and time"
                    : opensAt && Date.parse(closesAt) <= Date.parse(opensAt)
                      ? "This must come after it opens"
                      : cairoDate(new Date(closesAt)) >= basics.startDate
                        ? "This must come before departure"
                        : undefined,
                })}
                note={`Departure is ${formatDate(basics.startDate)}.`}
                onSave={(values) => save("room", values)}
                onReload={reload}
              >
                {({ draft, set, errors }) => (
                  <div className="grid gap-4 sm:grid-cols-2">
                    <DateTimeInput label="Opens" value={draft.opensAt} onValueChange={(opensAt) => set({ opensAt })} error={errors.opensAt} />
                    <DateTimeInput label="Closes" value={draft.closesAt} onValueChange={(closesAt) => set({ closesAt })} error={errors.closesAt} />
                  </div>
                )}
              </SettingForm>
            </SettingRow>
            <SettingRow label="Friends to pick" value={room.peerLimit === 1 ? "1 friend" : `Up to ${room.peerLimit} friends`}>
              <SettingForm initial={{ peerLimit: room.peerLimit as number | null }} check={({ peerLimit }) => ({ peerLimit: peerLimit ? undefined : "At least 1" })} onSave={({ peerLimit }) => save("room", { peerLimit: peerLimit! })} onReload={reload}>
                {({ draft, set, errors }) => <NumberInput label="Most friends a student can pick" value={draft.peerLimit} onValueChange={(peerLimit) => set({ peerLimit })} error={errors.peerLimit} />}
              </SettingForm>
            </SettingRow>
          </>
        ) : null}
      </SettingGroup>
      {room.enabled ? <Pairs tripId={trip.id} /> : null}
      <ConfirmDialog
        open={closing}
        onOpenChange={setClosing}
        title="Close room picks now?"
        description="Students can no longer pick or change a friend. Pairs that already match stay. You can open picks again until the window ends."
        confirmLabel="Close now"
        danger
        pending={pending}
        onConfirm={() => void setClosed(true)}
      />
    </SettingsPage>
  );
}
