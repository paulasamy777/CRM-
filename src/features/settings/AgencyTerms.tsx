"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Upload } from "lucide-react";
import { useRef, useState } from "react";
import { ErrorState, Loading, Skeleton } from "@/components/feedback";
import { SettingGroup, SettingRow } from "@/components/settings";
import { Button, ConfirmDialog, toast } from "@/components/ui";
import { api, getErrorMessage } from "@/lib/api";
import { formatDate } from "@/lib/dates";
import { queryKeys } from "@/lib/query/keys";

const MAX_MB = 10;

/** The TripIt terms that every family signs, on every trip (DSH-87). */
export function AgencyTerms() {
  const queryClient = useQueryClient();
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const query = useQuery({ queryKey: queryKeys.settings.terms, queryFn: ({ signal }) => api.settings.terms(signal), staleTime: 60_000 });
  // The link in the answer works for a few minutes, so a click asks for a new one.
  const open = useMutation({
    mutationFn: () => api.settings.terms(),
    onSuccess: ({ url }) => url && window.open(url, "_blank", "noopener"),
    onError: (error) => toast.error(getErrorMessage(error)),
  });
  const upload = useMutation({
    mutationFn: (next: File) => api.settings.uploadTerms(next),
    onSuccess: (next) => {
      queryClient.setQueryData(queryKeys.settings.terms, next);
      // Trips show the version too.
      void queryClient.invalidateQueries({ queryKey: queryKeys.trips.all });
      setFile(null);
      toast.success(`TripIt terms version ${next.terms?.version} saved`);
    },
  });
  if (query.isPending)
    return (
      <Loading>
        <Skeleton className="h-28" />
      </Loading>
    );
  if (query.isError) return <ErrorState error={query.error} onRetry={() => query.refetch()} what="the TripIt terms" />;
  const { terms } = query.data;
  return (
    <SettingGroup
      title="Permission slip"
      description="Every family signs the TripIt terms, on every trip. The terms of a school are on the page of its trip."
      actions={
        <Button icon={<Upload />} onClick={() => input.current?.click()}>
          {terms ? "New TripIt terms" : "Add TripIt terms"}
        </Button>
      }
    >
      <SettingRow
        label="TripIt terms"
        value={terms ? `Version ${terms.version}` : null}
        empty="None"
        detail={terms ? `${terms.fileName}, since ${formatDate(terms.updatedAt.slice(0, 10))}` : null}
        action={
          terms ? (
            <Button size="sm" variant="ghost" loading={open.isPending} onClick={() => open.mutate()}>
              Open<span className="sr-only"> TripIt terms</span>
            </Button>
          ) : null
        }
      />
      <input
        ref={input}
        type="file"
        hidden
        accept="application/pdf"
        aria-label="TripIt terms file"
        onChange={(event) => {
          const next = event.target.files?.[0];
          event.target.value = "";
          if (!next) return;
          upload.reset();
          if (next.type !== "application/pdf" || next.size > MAX_MB * 1024 * 1024) toast.error(`The file must be a PDF, up to ${MAX_MB} MB.`);
          else setFile(next);
        }}
      />
      <ConfirmDialog
        open={file !== null}
        onOpenChange={(isOpen) => !isOpen && setFile(null)}
        title={`Use this as version ${Number(terms?.version ?? 0) + 1}?`}
        description={`${file?.name ?? ""} will be part of every new permission slip, on every trip. Slips that are already signed do not change.`}
        confirmLabel="Save new version"
        pending={upload.isPending}
        error={upload.error ? getErrorMessage(upload.error) : undefined}
        onConfirm={() => file && upload.mutate(file)}
      />
    </SettingGroup>
  );
}
