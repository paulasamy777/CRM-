"use client";

import { useMutation, useQuery } from "@tanstack/react-query";
import { Upload } from "lucide-react";
import { useRef, useState } from "react";
import { SettingForm, SettingGroup, SettingRow, SettingsPage, SettingSwitch } from "@/components/settings";
import { Button, ConfirmDialog, DateTimeInput, Select, toast } from "@/components/ui";
import { api, getErrorMessage } from "@/lib/api";
import type { Terms } from "@/lib/api/schemas/trip";
import { cairoDate, formatDate, formatDateTime } from "@/lib/dates";
import { queryKeys } from "@/lib/query/keys";
import { useTrip, useTripSaved } from "../useTrip";

const MAX_MB = 10;
const ANYONE = "Anyone who may review IDs";

export function DocumentsSection() {
  const { trip, save, canEdit, reload } = useTrip();
  const { documents, basics, seatsBooked, slipsSigned } = trip;
  const options = useQuery({ queryKey: queryKeys.trips.options, queryFn: ({ signal }) => api.trips.options(signal), staleTime: 300_000, enabled: canEdit });
  const reviewers = options.data?.reviewers ?? (documents.reviewer ? [documents.reviewer] : []);
  return (
    <SettingsPage readOnly={!canEdit}>
      <SettingGroup title="ID upload">
        <SettingSwitch
          label="Ask for an ID"
          checked={documents.required}
          value={documents.required ? "Every student" : "Off"}
          detail={documents.required ? "National ID (front and back) or passport photo page" : null}
          onChange={(required) => save("documents", { required })}
        />
        {documents.required ? (
          <>
            <SettingRow label="Upload deadline" value={documents.deadline ? formatDateTime(documents.deadline) : null}>
              <SettingForm
                initial={{ deadline: documents.deadline }}
                check={({ deadline }) => ({ deadline: !deadline ? "Pick a day and time" : cairoDate(new Date(deadline)) >= basics.startDate ? "This must come before departure" : undefined })}
                note={`Departure is ${formatDate(basics.startDate)}.`}
                onSave={({ deadline }) => save("documents", { deadline })}
                onReload={reload}
              >
                {({ draft, set, errors }) => <DateTimeInput label="Upload deadline" value={draft.deadline} onValueChange={(deadline) => set({ deadline })} error={errors.deadline} />}
              </SettingForm>
            </SettingRow>
            <SettingRow label="Reviewed by" value={documents.reviewer?.name} empty={ANYONE}>
              <SettingForm
                initial={{ reviewerId: documents.reviewer?.id ?? "" }}
                canSave={options.isSuccess}
                onSave={({ reviewerId }) => save("documents", { reviewer: reviewers.find((person) => person.id === reviewerId) ?? null })}
                onReload={reload}
              >
                {({ draft, set }) => <Select label="Reviewed by" hideLabel value={draft.reviewerId} onChange={(event) => set({ reviewerId: event.target.value })} options={[{ value: "", label: ANYONE }, ...reviewers.map(({ id, name }) => ({ value: id, label: name }))]} />}
              </SettingForm>
            </SettingRow>
          </>
        ) : null}
      </SettingGroup>
      <SettingGroup title="Permission slip" description={`Signed during booking.${seatsBooked ? ` ${slipsSigned} of ${seatsBooked} have signed.` : ""}`} actions={canEdit ? <UploadTerms current={documents.schoolTerms} signed={slipsSigned} /> : null}>
        <TermsRow kind="agency" label="TripIt terms" terms={documents.agencyTerms} detail="Used on every trip" />
        <TermsRow kind="school" label="School terms" terms={documents.schoolTerms} detail="This trip only" />
        <SettingSwitch
          label="Parent or guardian"
          checked={documents.requireGuardian}
          value={documents.requireGuardian ? "Has to sign" : "Off"}
          detail="When someone else books, the parent or guardian gets a link to sign"
          onChange={(requireGuardian) => save("documents", { requireGuardian })}
        />
      </SettingGroup>
    </SettingsPage>
  );
}

function TermsRow({ kind, label, terms, detail }: { kind: "agency" | "school"; label: string; terms: Terms | null; detail: string }) {
  const { trip } = useTrip();
  const open = useMutation({
    mutationFn: () => api.trips.termsUrl(trip.id, kind),
    onSuccess: ({ url }) => window.open(url, "_blank", "noopener"),
    onError: (error) => toast.error(getErrorMessage(error)),
  });
  return (
    <SettingRow
      label={label}
      value={terms ? `Version ${terms.version}` : null}
      empty="None"
      detail={terms ? `${detail}, since ${formatDate(terms.updatedAt.slice(0, 10))}` : null}
      action={
        terms ? (
          <Button size="sm" variant="ghost" loading={open.isPending} onClick={() => open.mutate()}>
            Open<span className="sr-only"> {label}</span>
          </Button>
        ) : null
      }
    />
  );
}

/** A new file is a new version. Slips that are already signed keep the version they were signed with. */
function UploadTerms({ current, signed }: { current: Terms | null; signed: number }) {
  const { trip } = useTrip();
  const saved = useTripSaved();
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const upload = useMutation({
    mutationFn: (next: File) => api.trips.uploadTerms(trip.id, { version: trip.version, file: next }),
    onSuccess: (next) => {
      saved(next);
      setFile(null);
      toast.success(`School terms version ${next.documents.schoolTerms?.version} saved`);
    },
    onError: (error) => toast.error(getErrorMessage(error)),
  });
  const pick = (next: File | undefined) => {
    if (!next) return;
    if (next.type !== "application/pdf" || next.size > MAX_MB * 1024 * 1024) toast.error(`The file must be a PDF, up to ${MAX_MB} MB.`);
    else setFile(next);
  };
  return (
    <>
      <input
        ref={input}
        type="file"
        hidden
        accept="application/pdf"
        aria-label="School terms file"
        onChange={(event) => {
          pick(event.target.files?.[0]);
          event.target.value = "";
        }}
      />
      <Button icon={<Upload />} onClick={() => input.current?.click()}>
        {current ? "New school terms" : "Add school terms"}
      </Button>
      <ConfirmDialog
        open={file !== null}
        onOpenChange={(open) => !open && setFile(null)}
        title={`Use this as version ${Number(current?.version ?? 0) + 1}?`}
        description={`${file?.name ?? ""} will be part of every new permission slip.${signed ? ` The ${signed} slips that are already signed do not change.` : ""}`}
        confirmLabel="Save new version"
        pending={upload.isPending}
        onConfirm={() => file && upload.mutate(file)}
      />
    </>
  );
}
