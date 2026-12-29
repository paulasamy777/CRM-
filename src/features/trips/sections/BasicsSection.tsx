"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { PhotoGrid } from "@/components/PhotoGrid";
import { SettingForm, SettingGroup, SettingRow, SettingsPage } from "@/components/settings";
import { DateInput, Input, Select, Textarea } from "@/components/ui";
import { buttonClasses } from "@/components/ui/Button";
import { api } from "@/lib/api";
import { addDays, daysBetween, formatTime, formatWeekday, fromCairoInput } from "@/lib/dates";
import { queryKeys } from "@/lib/query/keys";
import { routes } from "@/lib/routes";
import { useTrip } from "../useTrip";

export function BasicsSection() {
  const { trip, save, canEdit, reload } = useTrip();
  const { basics, visibility, seatsBooked } = trip;
  const options = useQuery({ queryKey: queryKeys.trips.options, queryFn: ({ signal }) => api.trips.options(signal), staleTime: 300_000, enabled: canEdit });
  return (
    <SettingsPage readOnly={!canEdit}>
      <SettingGroup title="Basics" description="The name, dates and cover families see first.">
        <SettingRow label="Trip name" value={basics.name}>
          <SettingForm initial={{ name: basics.name }} check={({ name }) => ({ name: name.trim() ? undefined : "Give the trip a name" })} onSave={({ name }) => save("basics", { name: name.trim() })} onReload={reload}>
            {({ draft, set, errors }) => <Input label="Trip name" hideLabel value={draft.name} onChange={(event) => set({ name: event.target.value })} error={errors.name} />}
          </SettingForm>
        </SettingRow>
        <SettingRow label="Destination" value={basics.destination}>
          <SettingForm initial={{ destination: basics.destination }} check={({ destination }) => ({ destination: destination.trim() ? undefined : "Write where it goes" })} onSave={({ destination }) => save("basics", { destination: destination.trim() })} onReload={reload}>
            {({ draft, set, errors }) => (
              <>
                <Input label="Destination" hideLabel list="trip-places" value={draft.destination} onChange={(event) => set({ destination: event.target.value })} error={errors.destination} />
                <datalist id="trip-places">
                  {options.data?.destinations.map((place) => (
                    <option key={place} value={place} />
                  ))}
                </datalist>
              </>
            )}
          </SettingForm>
        </SettingRow>
        <SettingRow label="Dates" value={basics.startDate === basics.endDate ? formatWeekday(basics.startDate) : `${formatWeekday(basics.startDate)} to ${formatWeekday(basics.endDate)}`}>
          <SettingForm
            initial={{ startDate: basics.startDate as string | null, endDate: basics.endDate as string | null }}
            check={({ startDate, endDate }) => ({ startDate: startDate ? undefined : "Pick the first day", endDate: !endDate ? "Pick the last day" : startDate && endDate < startDate ? "The last day is before the first" : undefined })}
            note={seatsBooked ? "Families who booked get a WhatsApp update when dates change." : null}
            onSave={({ startDate, endDate }) => save("basics", { startDate: startDate!, endDate: endDate! })}
            onReload={reload}
          >
            {({ draft, set, errors }) => (
              <div className="grid gap-4 sm:grid-cols-2">
                {/* Moving the first day keeps the length of the trip. */}
                <DateInput label="Starts" value={draft.startDate} onValueChange={(startDate) => set({ startDate, endDate: startDate && draft.startDate && draft.endDate ? addDays(startDate, Math.max(0, daysBetween(draft.startDate, draft.endDate))) : draft.endDate })} error={errors.startDate} />
                <DateInput label="Ends" min={draft.startDate ?? undefined} value={draft.endDate} onValueChange={(endDate) => set({ endDate })} error={errors.endDate} />
              </div>
            )}
          </SettingForm>
        </SettingRow>
        <SettingRow label="Leaves at" value={basics.departureTime && formatTime(fromCairoInput(`${basics.startDate}T${basics.departureTime}`))} empty="Not set yet" detail="On the boarding pass">
          <SettingForm initial={{ departureTime: basics.departureTime ?? "" }} onSave={({ departureTime }) => save("basics", { departureTime: departureTime || null })} onReload={reload}>
            {({ draft, set }) => <Input label="Leaves at" hideLabel type="time" value={draft.departureTime} onChange={(event) => set({ departureTime: event.target.value })} />}
          </SettingForm>
        </SettingRow>
        <SettingRow label="Short description" value={basics.description} empty="Not written yet">
          <SettingForm initial={{ description: basics.description }} check={({ description }) => ({ description: description.trim() ? undefined : "Write a sentence or two" })} onSave={({ description }) => save("basics", { description: description.trim() })} onReload={reload}>
            {({ draft, set, errors }) => <Textarea label="Short description" hideLabel rows={4} value={draft.description} onChange={(event) => set({ description: event.target.value })} error={errors.description} />}
          </SettingForm>
        </SettingRow>
        <SettingRow
          label="School"
          value={visibility.school?.name ?? "Every school"}
          action={
            canEdit ? (
              <Link href={routes.trip(trip.id, "visibility")} className={buttonClasses("ghost", "sm")}>
                Change<span className="sr-only"> who can book</span>
              </Link>
            ) : null
          }
        />
        <SettingRow label="Trip manager" value={basics.manager?.name} empty="Nobody yet">
          <SettingForm
            initial={{ managerId: basics.manager?.id ?? "" }}
            canSave={options.isSuccess}
            onSave={({ managerId }) => save("basics", { manager: options.data?.managers.find((person) => person.id === managerId) ?? null })}
            onReload={reload}
          >
            {({ draft, set }) => (
              <Select
                label="Trip manager"
                hideLabel
                value={draft.managerId}
                onChange={(event) => set({ managerId: event.target.value })}
                options={[{ value: "", label: "Nobody yet" }, ...(options.data?.managers ?? (basics.manager ? [basics.manager] : [])).map((person) => ({ value: person.id, label: person.name }))]}
              />
            )}
          </SettingForm>
        </SettingRow>
      </SettingGroup>
      <PhotoGrid
        cover
        photos={trip.basics.photos}
        readOnly={!canEdit}
        description="The first one is the cover. Drag to reorder."
        empty="No photos yet. The first one you add becomes the cover."
        onUpload={(file) => api.trips.uploadPhoto(trip.id, file)}
        onSave={(photos) => save("basics", { photos })}
      />
    </SettingsPage>
  );
}
