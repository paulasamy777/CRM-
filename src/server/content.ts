import "server-only";
import type { ContentPatch, SiteContent } from "@/lib/api/schemas/content";
import { addAudit } from "./audit";
import { db, type Executor } from "./db";
import { invalid } from "./errors";
import { filesById, PHOTO, publicUrl, readForm, saveUpload, storePhotos, toPhotos } from "./files";
import { refreshWebsite } from "./jobs";
import type { StoredPhoto } from "./schema";
import type { Staff } from "./session";
import { readSingleton, saveSingleton } from "./singletons";

type Stored = Omit<SiteContent, "version" | "gallery" | "films"> & { gallery: StoredPhoto[]; films: (Omit<SiteContent["films"][number], "thumbnail"> & { thumbnail: StoredPhoto })[] };

const NAMES: Record<keyof ContentPatch, string> = { gallery: "Gallery", films: "Trip films", stats: "Home numbers", partners: "Partner schools", faq: "FAQ", contact: "Contact" };

export async function getContent(tx: Executor = db()): Promise<SiteContent> {
  const { version, data } = (await readSingleton<Stored>(tx, "content"))!;
  const files = await filesById(tx, [...data.gallery, ...data.films.map((film) => film.thumbnail)].map((photo) => photo.id));
  return {
    ...data,
    version,
    gallery: toPhotos(data.gallery, files),
    films: data.films.flatMap((film) => toPhotos([film.thumbnail], files).map((thumbnail) => ({ ...film, thumbnail }))),
  };
}

export function saveContent(staff: Staff, { version, ...patch }: ContentPatch & { version: number }): Promise<SiteContent> {
  if (patch.films?.some((film) => !film.thumbnail.alt.trim())) throw invalid("Every photo needs a description.");
  return db().transaction(async (tx) => {
    const { data } = (await readSingleton<Stored>(tx, "content"))!;
    const { gallery, films, ...rest } = patch;
    const next: Stored = { ...data, ...rest };
    if (gallery) next.gallery = await storePhotos(tx, gallery);
    if (films) next.films = (await storePhotos(tx, films.map((film) => film.thumbnail))).map((thumbnail, index) => ({ ...films[index], thumbnail }));
    await saveSingleton(tx, "content", version, next);
    for (const key of Object.keys(patch) as (keyof ContentPatch)[]) await addAudit(tx, staff, { area: "content", record: { id: key, label: NAMES[key] }, action: "Changed" });
    await refreshWebsite(tx, ["site"]);
    return getContent(tx);
  });
}

export async function uploadContentPhoto(request: Request) {
  const file = await saveUpload(db(), (await readForm(request)).get("file"), PHOTO, true);
  return { id: file.id, url: publicUrl(file), alt: "" };
}
