"use client";

import { useQuery } from "@tanstack/react-query";
import { ImagePlus } from "lucide-react";
import Link from "next/link";
import { useRef, useState } from "react";
import { SortableList } from "@/components/SortableList";
import { SettingForm, SettingGroup, SettingRow, SettingsPage } from "@/components/settings";
import { Button, DateInput, Dialog, Input, Select, Textarea, toast } from "@/components/ui";
import { buttonClasses } from "@/components/ui/Button";
import { api, getErrorMessage } from "@/lib/api";
import type { Photo } from "@/lib/api/schemas/trip";
import { addDays, daysBetween, formatWeekday } from "@/lib/dates";
import { queryKeys } from "@/lib/query/keys";
import { routes } from "@/lib/routes";
import { useTrip } from "../useTrip";

const MAX_MB = 10;
const PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp"];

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
      <Photos />
    </SettingsPage>
  );
}

function Photos() {
  const { trip, save, canEdit } = useTrip();
  const { photos } = trip.basics;
  const input = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(0);
  const [open, setOpen] = useState<Photo | null>(null);

  const store = async (next: Photo[]) => {
    try {
      await save("basics", { photos: next });
      return true;
    } catch (error) {
      toast.error(getErrorMessage(error));
      return false;
    }
  };
  const add = async (files: File[]) => {
    const good = files.filter((file) => PHOTO_TYPES.includes(file.type) && file.size <= MAX_MB * 1024 * 1024);
    if (good.length < files.length) toast.error(`Photos must be JPG, PNG or WebP, up to ${MAX_MB} MB each.`);
    if (!good.length) return;
    setUploading(good.length);
    const results = await Promise.allSettled(good.map((file) => api.trips.uploadPhoto(trip.id, file)));
    const added = results.flatMap((result) => (result.status === "fulfilled" ? [result.value] : []));
    const failed = results.find((result) => result.status === "rejected");
    if (failed) toast.error(getErrorMessage(failed.reason));
    if (added.length) await store([...photos, ...added]);
    setUploading(0);
  };

  return (
    <SettingGroup
      title="Photos"
      description="The first one is the cover. Drag to reorder."
      actions={
        canEdit ? (
          <>
            <input ref={input} type="file" multiple hidden accept={PHOTO_TYPES.join(",")} aria-label="Photo files" onChange={(event) => { void add([...(event.target.files ?? [])]); event.target.value = ""; }} />
            <Button icon={<ImagePlus />} loading={uploading > 0} onClick={() => input.current?.click()}>
              Add photos
            </Button>
          </>
        ) : null
      }
    >
      <div className="p-4">
        {photos.length ? (
          <SortableList
            grid
            items={photos}
            disabled={!canEdit}
            labelOf={(photo) => `photo ${photos.indexOf(photo) + 1}`}
            onReorder={(next) => void store(next)}
            className="grid grid-cols-2 gap-3 sm:grid-cols-4"
            renderItem={(photo, handle, index) => (
              <div className="relative overflow-hidden rounded-control">
                <button type="button" aria-label={`Open photo ${index + 1}${photo.alt ? `: ${photo.alt}` : ""}`} onClick={() => setOpen(photo)} className="block w-full -outline-offset-2">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={photo.url} alt="" className="aspect-[4/3] w-full object-cover" />
                </button>
                {index === 0 ? <span className="pointer-events-none absolute top-2 left-2 rounded-md bg-strong px-2 py-0.5 text-xs font-medium text-on-strong">Cover</span> : null}
                {handle ? <span className="absolute right-1.5 bottom-1.5 rounded-lg bg-canvas">{handle}</span> : null}
              </div>
            )}
          />
        ) : (
          <p className="text-muted">No photos yet. The first one you add becomes the cover.</p>
        )}
      </div>
      {open ? (
        <PhotoDialog
          key={open.id}
          photo={open}
          readOnly={!canEdit}
          onClose={() => setOpen(null)}
          onSave={(alt) => store(photos.map((photo) => (photo.id === open.id ? { ...photo, alt } : photo)))}
          onRemove={() => store(photos.filter((photo) => photo.id !== open.id))}
        />
      ) : null}
    </SettingGroup>
  );
}

function PhotoDialog({ photo, readOnly, onClose, onSave, onRemove }: { photo: Photo; readOnly: boolean; onClose: () => void; onSave: (alt: string) => Promise<boolean>; onRemove: () => Promise<boolean> }) {
  const [alt, setAlt] = useState(photo.alt);
  const [pending, setPending] = useState<"save" | "remove" | null>(null);
  const run = async (kind: "save" | "remove", work: () => Promise<boolean>) => {
    setPending(kind);
    if (await work()) onClose();
    else setPending(null);
  };
  return (
    <Dialog
      open
      onOpenChange={(open) => !open && !pending && onClose()}
      title="Photo"
      footer={
        readOnly ? null : (
          <>
            <Button variant="ghost" className="text-danger sm:mr-auto" loading={pending === "remove"} disabled={pending !== null} onClick={() => void run("remove", onRemove)}>
              Remove photo
            </Button>
            <Button variant="strong" loading={pending === "save"} disabled={pending !== null} onClick={() => void run("save", () => onSave(alt.trim()))}>
              Save
            </Button>
          </>
        )
      }
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={photo.url} alt={photo.alt} className="mb-4 max-h-80 w-full rounded-control object-contain" />
      {readOnly ? <p>{photo.alt}</p> : <Input label="Description" hint="Read out to people who cannot see the photo, for example: Students on the dunes at sunset." value={alt} onChange={(event) => setAlt(event.target.value)} />}
    </Dialog>
  );
}
