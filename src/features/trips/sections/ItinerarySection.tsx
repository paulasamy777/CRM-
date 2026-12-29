"use client";

import { useState } from "react";
import { DayList } from "@/components/trips/DayList";
import { SettingForm, SettingGroup, SettingRow, SettingsPage } from "@/components/settings";
import { Textarea, toast } from "@/components/ui";
import { getErrorMessage } from "@/lib/api";
import type { Trip, TripDay } from "@/lib/api/schemas/trip";
import { daysBetween } from "@/lib/dates";
import { toLines } from "../sections";
import { useTrip } from "../useTrip";

type ListKey = Exclude<keyof Trip["itinerary"], "days">;

const LISTS: { key: ListKey; label: string }[] = [
  { key: "transportAndStay", label: "Transport and stay" },
  { key: "included", label: "Included" },
  { key: "notIncluded", label: "Not included" },
  { key: "importantInfo", label: "Important info" },
];

export function ItinerarySection() {
  const { trip, save, canEdit, reload } = useTrip();
  const { basics, itinerary } = trip;
  const [state, setState] = useState<{ saving: boolean; error?: string }>({ saving: false });
  const length = daysBetween(basics.startDate, basics.endDate) + 1;
  const days = itinerary.days.length;

  const saveDays = async (next: TripDay[]) => {
    setState({ saving: true });
    try {
      await save("itinerary", { days: next });
      setState({ saving: false });
    } catch (error) {
      setState({ saving: false, error: getErrorMessage(error) });
      toast.error(getErrorMessage(error));
      throw error;
    }
  };

  return (
    <SettingsPage readOnly={!canEdit}>
      <section className="min-w-0">
        <h2>Itinerary</h2>
        <p className="mb-3 text-sm text-muted">One row per day. Drag to reorder.</p>
        {days !== length ? (
          <p className="mb-3 rounded-control border border-warning-line bg-warning-bg p-3 text-sm">
            The trip dates cover {length === 1 ? "1 day" : `${length} days`}, and this itinerary has {days}. Add or remove days, or change the dates in Basics.
          </p>
        ) : null}
        <DayList days={itinerary.days} startDate={basics.startDate} readOnly={!canEdit} saving={state.saving} error={state.error} onChange={saveDays} />
      </section>
      <SettingGroup title="Good to know">
        {LISTS.map(({ key, label }) => (
          <SettingRow key={key} label={label} value={itinerary[key].join("\n")} empty="Nothing yet">
            <SettingForm initial={{ text: itinerary[key].join("\n") }} onSave={({ text }) => save("itinerary", { [key]: toLines(text) })} onReload={reload}>
              {({ draft, set }) => <Textarea label={label} hideLabel rows={5} hint="One per line." value={draft.text} onChange={(event) => set({ text: event.target.value })} />}
            </SettingForm>
          </SettingRow>
        ))}
      </SettingGroup>
    </SettingsPage>
  );
}
