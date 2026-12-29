"use client";

import { useQuery } from "@tanstack/react-query";
import { CopyButton } from "@/components/CopyButton";
import { SettingForm, SettingGroup, SettingRow, SettingsPage, SettingSwitch } from "@/components/settings";
import { DateTimeInput, Input, NumberInput, RadioCards, Select } from "@/components/ui";
import { api } from "@/lib/api";
import { cairoDate, formatDate, formatDateTime } from "@/lib/dates";
import { queryKeys } from "@/lib/query/keys";
import { useTrip } from "../useTrip";

export function VisibilitySection() {
  const { trip, save, canEdit, reload } = useTrip();
  const { visibility, basics, seatsBooked } = trip;
  const isSchool = visibility.audience === "school";
  const options = useQuery({ queryKey: queryKeys.trips.options, queryFn: ({ signal }) => api.trips.options(signal), staleTime: 300_000, enabled: canEdit });
  const schools = options.data?.schools ?? [];
  return (
    <SettingsPage readOnly={!canEdit}>
      <SettingGroup title="Who can see and book it">
        <SettingRow label="Open to" title="Who can see and book it" value={isSchool ? visibility.school?.name : "Everyone"} detail={isSchool ? "Hidden from the list. Opens with the code or the link." : "Listed on the Trips page"}>
          <SettingForm
            initial={{ audience: visibility.audience, schoolId: visibility.school?.id ?? "" }}
            canSave={options.isSuccess}
            check={({ audience, schoolId }) => ({ schoolId: audience === "school" && !schoolId ? "Pick the school" : undefined })}
            note={seatsBooked ? "Families who already booked keep their seats." : null}
            onSave={({ audience, schoolId }) => {
              const school = audience === "school" ? schools.find((item) => item.id === schoolId) : undefined;
              const isSame = school?.id === visibility.school?.id;
              return save("visibility", { audience, school: school ? { id: school.id, name: school.name } : null, ...(isSame ? {} : { code: school?.code ?? null }) });
            }}
            onReload={reload}
          >
            {({ draft, set, errors }) => (
              <>
                <RadioCards
                  label="Who can see and book it"
                  hideLabel
                  columns={2}
                  value={draft.audience}
                  onValueChange={(audience) => set({ audience })}
                  options={[
                    { value: "public", label: "Everyone", description: "Listed on the Trips page." },
                    { value: "school", label: "One school only", description: "Hidden from the list. Opens with the school code or the private link." },
                  ]}
                />
                {draft.audience === "school" ? (
                  <Select label="School" value={draft.schoolId} onChange={(event) => set({ schoolId: event.target.value })} error={errors.schoolId} options={[{ value: "", label: options.isSuccess ? "Pick a school" : "Loading" }, ...schools.map(({ id, name }) => ({ value: id, label: name }))]} />
                ) : null}
              </>
            )}
          </SettingForm>
        </SettingRow>
        {isSchool ? (
          <>
            <SettingRow label="School code" value={visibility.code ? <span className="font-mono">{visibility.code}</span> : null}>
              <SettingForm
                initial={{ code: visibility.code ?? "" }}
                check={({ code }) => ({ code: /^[A-Z0-9-]{4,20}$/.test(code) ? undefined : "Use 4 to 20 letters, numbers or dashes" })}
                note="The old code stops working right away."
                onSave={({ code }) => save("visibility", { code })}
                onReload={reload}
              >
                {({ draft, set, errors }) => <Input label="School code" hideLabel autoCapitalize="characters" autoComplete="off" value={draft.code} onChange={(event) => set({ code: event.target.value.toUpperCase().replace(/\s/g, "") })} error={errors.code} />}
              </SettingForm>
            </SettingRow>
            <SettingRow label="Private link" value={visibility.privateLink ? <span className="break-all">{visibility.privateLink}</span> : null} action={visibility.privateLink ? <CopyButton text={visibility.privateLink} variant="ghost" /> : null} />
          </>
        ) : null}
      </SettingGroup>
      <SettingGroup title="Seats">
        <SettingRow label="Seats" value={visibility.seats ? String(visibility.seats) : null} detail={visibility.seats ? `${seatsBooked} booked` : null}>
          <SettingForm
            initial={{ seats: (visibility.seats || null) as number | null }}
            check={({ seats }) => ({ seats: !seats ? "Enter the number of seats" : seats < seatsBooked ? `${seatsBooked} seats are already booked` : undefined })}
            onSave={({ seats }) => save("visibility", { seats: seats! })}
            onReload={reload}
          >
            {({ draft, set, errors }) => <NumberInput label="Seats" hideLabel value={draft.seats} onValueChange={(seats) => set({ seats })} error={errors.seats} />}
          </SettingForm>
        </SettingRow>
        <SettingRow label="Booking closes" value={visibility.bookingClosesAt ? formatDateTime(visibility.bookingClosesAt) : null}>
          <SettingForm
            initial={{ bookingClosesAt: visibility.bookingClosesAt }}
            check={({ bookingClosesAt }) => ({ bookingClosesAt: !bookingClosesAt ? "Pick a day and time" : cairoDate(new Date(bookingClosesAt)) > basics.startDate ? "This is after departure" : undefined })}
            note={`Departure is ${formatDate(basics.startDate)}.`}
            onSave={(values) => save("visibility", values)}
            onReload={reload}
          >
            {({ draft, set, errors }) => <DateTimeInput label="Booking closes" value={draft.bookingClosesAt} onValueChange={(bookingClosesAt) => set({ bookingClosesAt })} error={errors.bookingClosesAt} />}
          </SettingForm>
        </SettingRow>
        <SettingSwitch label="Show seats left" checked={visibility.showSpotsLeft} detail="Families see how many seats are left on the trip page" onChange={(showSpotsLeft) => save("visibility", { showSpotsLeft })} />
      </SettingGroup>
    </SettingsPage>
  );
}
