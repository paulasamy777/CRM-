"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ImagePlus, Images, Search } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { EmptyState, ErrorState, Loading, Skeleton } from "@/components/feedback";
import { Button, Checkbox, ConfirmDialog, Dialog, Input, toast } from "@/components/ui";
import { api, getErrorMessage } from "@/lib/api";
import type { AlbumPhoto, FieldTraveller } from "@/lib/api/schemas/field";
import { queryKeys } from "@/lib/query/keys";
import { addToOutbox, useOutbox } from "./outbox";
import { find } from "./People";
import { preparePhoto } from "./photo";

type Ready = Awaited<ReturnType<typeof preparePhoto>>;

/** The private album of the trip. Families see it in My trips, and a photo is blurred when someone in it did not agree (OFF-05). */
export function Album({ tripId, travellers }: { tripId: string; travellers: readonly FieldTraveller[] }) {
  const picker = useRef<HTMLInputElement>(null);
  const [reading, setReading] = useState(false);
  const [ready, setReady] = useState<Ready[] | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const waiting = useOutbox().filter((item) => item.type === "photo" && item.tripId === tripId).length;
  const album = useQuery({ queryKey: queryKeys.field.album(tripId), queryFn: ({ signal }) => api.field.album(tripId, signal), staleTime: 60_000, refetchInterval: 4 * 60_000 });
  const open = album.data?.find((photo) => photo.id === openId);

  const read = async (files: File[]) => {
    setReading(true);
    const done: Ready[] = [];
    for (const file of files) await preparePhoto(file).then((photo) => done.push(photo), () => toast.error(`${file.name} is not a photo we can read.`));
    setReading(false);
    if (done.length) setReady(done);
  };

  return (
    <div className="flex flex-col gap-4">
      <input
        ref={picker}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        multiple
        hidden
        aria-label="Photos"
        onChange={(event) => {
          void read([...(event.target.files ?? [])]);
          event.target.value = "";
        }}
      />
      <Button variant="primary" size="lg" icon={<ImagePlus />} loading={reading} onClick={() => picker.current?.click()}>
        Add photos
      </Button>
      {waiting ? <p className="text-center text-sm text-muted">{waiting === 1 ? "1 photo is" : `${waiting} photos are`} waiting to send.</p> : null}
      {album.isPending ? (
        <Loading className="grid grid-cols-3 gap-2">
          {Array.from({ length: 6 }, (_, index) => (
            <Skeleton key={index} className="aspect-square" />
          ))}
        </Loading>
      ) : album.data?.length ? (
        <ul className="grid grid-cols-3 gap-2">
          {album.data.map((photo, index) => (
            <li key={photo.id}>
              <button type="button" onClick={() => setOpenId(photo.id)} aria-label={`Photo ${index + 1}, ${photo.bookingIds.length} tagged`} className="relative block aspect-square w-full overflow-hidden rounded-control bg-subtle">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={photo.url} alt="" loading="lazy" className="size-full object-cover" />
              </button>
            </li>
          ))}
        </ul>
      ) : album.data ? (
        <EmptyState icon={<Images />} title="No photos yet" description="Families of this trip see the album in My trips." />
      ) : (
        <ErrorState error={album.error} what="the album" onRetry={() => void album.refetch()} />
      )}
      {ready ? (
        <TagDialog
          title={ready.length === 1 ? "Who is in this photo?" : `Who is in these ${ready.length} photos?`}
          photos={ready.map((photo) => photo.file)}
          travellers={travellers}
          saveLabel={ready.length === 1 ? "Add photo" : `Add ${ready.length} photos`}
          onClose={() => setReady(null)}
          onSave={(bookingIds) => {
            for (const photo of ready) void addToOutbox({ id: crypto.randomUUID(), tripId, type: "photo", bookingIds, ...photo });
            setReady(null);
          }}
        />
      ) : null}
      {open ? <PhotoDialog key={open.id} tripId={tripId} photo={open} travellers={travellers} onClose={() => setOpenId(null)} /> : null}
    </div>
  );
}

function PhotoDialog({ tripId, photo, travellers, onClose }: { tripId: string; photo: AlbumPhoto; travellers: readonly FieldTraveller[]; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [asking, setAsking] = useState(false);
  const onSuccess = (album: AlbumPhoto[]) => {
    queryClient.setQueryData(queryKeys.field.album(tripId), album);
    onClose();
  };
  const tag = useMutation({ mutationFn: (bookingIds: string[]) => api.field.tagPhoto(tripId, photo.id, bookingIds), onSuccess });
  const remove = useMutation({ mutationFn: () => api.field.removePhoto(tripId, photo.id), onSuccess });
  if (asking) return <ConfirmDialog open onOpenChange={setAsking} title="Delete this photo?" description="Families will not see it any more. This cannot be undone." confirmLabel="Delete photo" danger pending={remove.isPending} error={remove.error ? getErrorMessage(remove.error) : undefined} onConfirm={() => remove.mutate()} />;
  return <TagDialog title="Who is in this photo?" photos={[photo.url]} initial={photo.bookingIds} travellers={travellers} saveLabel="Save" pending={tag.isPending} error={tag.error ? getErrorMessage(tag.error) : undefined} onClose={onClose} onDelete={() => setAsking(true)} onSave={(bookingIds) => tag.mutate(bookingIds)} />;
}

function TagDialog({ title, photos, travellers, initial = [], saveLabel, pending, error, onSave, onDelete, onClose }: { title: string; photos: (File | string)[]; travellers: readonly FieldTraveller[]; initial?: readonly string[]; saveLabel: string; pending?: boolean; error?: string; onSave: (bookingIds: string[]) => void; onDelete?: () => void; onClose: () => void }) {
  const [chosen, setChosen] = useState<ReadonlySet<string>>(new Set(initial));
  const [q, setQ] = useState("");
  const toggle = (id: string, on: boolean) => {
    const next = new Set(chosen);
    if (on) next.add(id);
    else next.delete(id);
    setChosen(next);
  };
  return (
    <Dialog
      open
      onOpenChange={onClose}
      title={title}
      description="Tick everyone whose face you can see. The photo is blurred for other families until all of them agree to photos."
      footer={
        <>
          {onDelete ? (
            <Button variant="danger" onClick={onDelete}>
              Delete
            </Button>
          ) : (
            <Button onClick={onClose}>Cancel</Button>
          )}
          <Button variant="strong" loading={Boolean(pending)} onClick={() => onSave([...chosen])}>
            {saveLabel}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <ul className="flex gap-2 overflow-x-auto">
          {photos.map((photo, index) => (
            <li key={index} className="shrink-0">
              <Preview photo={photo} large={photos.length === 1} />
            </li>
          ))}
        </ul>
        {error ? (
          <p role="alert" className="text-sm text-danger">
            {error}
          </p>
        ) : null}
        <Input label="Find a traveller" hideLabel type="search" placeholder="Name or booking code" prefix={<Search />} value={q} onChange={(event) => setQ(event.target.value)} />
        <ul className="flex flex-col gap-4">
          {find(travellers, q).map((person) => (
            <li key={person.id}>
              <Checkbox checked={chosen.has(person.id)} onCheckedChange={(on) => toggle(person.id, on)} label={person.name} description={person.photoConsent ? undefined : "Has not agreed to photos"} />
            </li>
          ))}
        </ul>
      </div>
    </Dialog>
  );
}

function Preview({ photo, large }: { photo: File | string; large: boolean }) {
  const [url, setUrl] = useState(typeof photo === "string" ? photo : "");
  useEffect(() => {
    if (typeof photo === "string") return;
    const made = URL.createObjectURL(photo);
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setUrl(made);
    return () => URL.revokeObjectURL(made);
  }, [photo]);
  // eslint-disable-next-line @next/next/no-img-element
  return url ? <img src={url} alt="The photo" className={large ? "max-h-64 rounded-control" : "size-24 rounded-control object-cover"} /> : null;
}
