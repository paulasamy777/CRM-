"use client";

import { ImagePlus } from "lucide-react";
import { useRef, useState } from "react";
import { SortableList } from "@/components/SortableList";
import { SettingGroup } from "@/components/settings";
import { Button, Dialog, Input, toast } from "@/components/ui";
import { getErrorMessage } from "@/lib/api";
import type { Photo } from "@/lib/api/schemas/trip";
import { goodPhotos, PHOTO_RULE, PHOTO_TYPES } from "@/lib/photos";

interface PhotoGridProps {
  photos: Photo[];
  description: string;
  empty: string;
  /** Marks the first photo as the cover. */
  cover?: boolean;
  readOnly?: boolean;
  onUpload: (file: File) => Promise<Photo>;
  onSave: (photos: Photo[]) => Promise<unknown>;
}

/** Add, reorder, describe and remove photos. Every change is saved at once. */
export function PhotoGrid({ photos, description, empty, cover, readOnly, onUpload, onSave }: PhotoGridProps) {
  const canEdit = !readOnly;
  const input = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(0);
  const [open, setOpen] = useState<Photo | null>(null);

  const store = async (next: Photo[]) => {
    try {
      await onSave(next);
      return true;
    } catch (error) {
      toast.error(getErrorMessage(error));
      return false;
    }
  };
  const add = async (files: File[]) => {
    const good = goodPhotos(files);
    if (good.length < files.length) toast.error(PHOTO_RULE);
    if (!good.length) return;
    setUploading(good.length);
    const results = await Promise.allSettled(good.map((file) => onUpload(file)));
    const added = results.flatMap((result) => (result.status === "fulfilled" ? [result.value] : []));
    const failed = results.find((result) => result.status === "rejected");
    if (failed) toast.error(getErrorMessage(failed.reason));
    if (added.length) await store([...photos, ...added]);
    setUploading(0);
  };

  return (
    <SettingGroup
      title="Photos"
      description={description}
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
                {cover && index === 0 ? <span className="pointer-events-none absolute top-2 left-2 rounded-md bg-strong px-2 py-0.5 text-xs font-medium text-on-strong">Cover</span> : null}
                {photo.alt ? null : <span className="pointer-events-none absolute bottom-2 left-2 rounded-md bg-warning-bg px-2 py-0.5 text-xs font-medium text-warning">No description</span>}
                {handle ? <span className="absolute right-1.5 bottom-1.5 rounded-lg bg-canvas">{handle}</span> : null}
              </div>
            )}
          />
        ) : (
          <p className="text-muted">{empty}</p>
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
