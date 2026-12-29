import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { and, eq, inArray, isNull, sql } from "drizzle-orm";
import { ApiError } from "@/lib/api/errors";
import type { Photo } from "@/lib/api/schemas/trip";
import { db, type Executor } from "./db";
import { serverEnv } from "./env";
import { invalid, notFound } from "./errors";
import { newId } from "./ids";
import { fileBytes, files, type StoredPhoto } from "./schema";

type FileRow = typeof files.$inferSelect;

const MAX_BYTES = 10 * 1024 * 1024;
/** How long a link to a private file works (SRS 7.1). */
const LINK_MINUTES = 5;

const IMAGES = ["image/jpeg", "image/png", "image/webp"];
export const PHOTO = { types: IMAGES, message: "Photos must be JPG, PNG or WebP, up to 10 MB each." };
export const ID_FILE = { types: ["image/jpeg", "image/png", "application/pdf"], message: "Send a JPG, PNG or PDF, up to 10 MB." };
export const PDF = { types: ["application/pdf"], message: "The terms must be a PDF, up to 10 MB." };

/** What the first bytes say. The name and the type that a browser sends can be anything. */
export function sniff(bytes: Uint8Array): string | null {
  const text = Buffer.from(bytes.subarray(0, 12)).toString("latin1");
  if (text.startsWith("\xff\xd8\xff")) return "image/jpeg";
  if (text.startsWith("\x89PNG\r\n\x1a\n")) return "image/png";
  if (text.startsWith("RIFF") && text.slice(8, 12) === "WEBP") return "image/webp";
  if (text.startsWith("%PDF-")) return "application/pdf";
  return null;
}

const inDatabase = () => serverEnv().FILES_IN_DATABASE === "true";
const pathOf = (id: string) => path.join(serverEnv().UPLOADS_DIR, id);

/** Reads the form of an upload. The size is checked before the whole body is in memory. */
export async function readForm(request: Request): Promise<FormData> {
  if (Number(request.headers.get("content-length") ?? 0) > MAX_BYTES + 64 * 1024) throw new ApiError(413, "too_large", "This file is over 10 MB.");
  try {
    return await request.formData();
  } catch {
    throw invalid("Choose a file and try again.");
  }
}

export async function saveUpload(tx: Executor, value: FormDataEntryValue | null, rule: { types: string[]; message: string }, isPublic: boolean): Promise<FileRow> {
  if (!(value instanceof File) || value.size === 0 || value.size > MAX_BYTES) throw invalid(rule.message);
  const bytes = new Uint8Array(await value.arrayBuffer());
  const type = sniff(bytes);
  if (!type || !rule.types.includes(type)) throw invalid(rule.message);
  return saveBytes(tx, bytes, { name: value.name.slice(0, 200) || "file", type, isPublic });
}

export async function saveBytes(tx: Executor, bytes: Uint8Array, file: { name: string; type: string; isPublic: boolean; expiresAt?: Date }): Promise<FileRow> {
  const id = newId("file");
  if (!inDatabase()) {
    await mkdir(serverEnv().UPLOADS_DIR, { recursive: true });
    await writeFile(pathOf(id), bytes, { mode: 0o600 });
  }
  const [row] = await tx.insert(files).values({ id, ...file, size: bytes.length }).returning();
  if (inDatabase()) await tx.insert(fileBytes).values({ id, bytes: Buffer.from(bytes) });
  return row;
}

/** Exports hold private data, so they do not stay. */
export async function deleteExpiredFiles(): Promise<number> {
  const over = await db().select({ id: files.id }).from(files).where(sql`${files.expiresAt} < now()`);
  await deleteFiles(db(), over.map((file) => file.id));
  return over.length;
}

/** Removes the bytes as well. Used when IDs are no longer needed (WEB-94). */
export async function deleteFiles(tx: Executor, ids: string[]): Promise<void> {
  if (!ids.length) return;
  // The pictures of the demo data are shared, and they are not uploads.
  await tx.delete(files).where(and(inArray(files.id, ids), isNull(files.staticUrl)));
  if (!inDatabase()) await Promise.all(ids.map((id) => rm(pathOf(id), { force: true })));
}

function sign(id: string, expires: number): string {
  const secret = serverEnv().FILE_SECRET ?? (process.env.NODE_ENV === "production" ? null : "only-for-development-and-tests-000");
  if (!secret) throw new ApiError(503, "files_not_configured", "Private files are not set up yet.");
  return createHmac("sha256", secret).update(`${id}.${expires}`).digest("base64url");
}

/** A link that anyone who has it can open for a few minutes. Make it after the permission check, never before. */
export function privateUrl(file: Pick<FileRow, "id" | "staticUrl">): string {
  if (file.staticUrl) return file.staticUrl;
  const expires = Math.floor(Date.now() / 1000) + LINK_MINUTES * 60;
  return `/api/files/${file.id}?expires=${expires}&signature=${sign(file.id, expires)}`;
}

export const publicUrl = (file: Pick<FileRow, "id" | "staticUrl">) => file.staticUrl ?? `/api/files/${file.id}`;
/** For the website, which is on another address. */
export const absoluteUrl = (url: string) => new URL(url, serverEnv().APP_ORIGIN).href;

/** The bytes of a file. null when they are gone. */
export async function readFileBytes({ id, staticUrl }: Pick<FileRow, "id" | "staticUrl">): Promise<Uint8Array | null> {
  if (staticUrl) return readFile(path.join(process.cwd(), "public", staticUrl)).catch(() => null);
  if (inDatabase()) return (await db().select().from(fileBytes).where(eq(fileBytes.id, id)))[0]?.bytes ?? null;
  return readFile(pathOf(id)).catch(() => null);
}

export async function openFile(id: string, search: URLSearchParams): Promise<Response> {
  const [file] = await db().select().from(files).where(eq(files.id, id));
  if (!file || file.staticUrl) throw notFound("this file");
  if (!file.isPublic) {
    const expires = Number(search.get("expires"));
    const given = Buffer.from(search.get("signature") ?? "");
    const right = Buffer.from(sign(id, expires));
    if (given.length !== right.length || !timingSafeEqual(given, right) || expires * 1000 < Date.now()) throw new ApiError(403, "link_expired", "This link has expired. Go back and open the file again.");
  }
  const bytes = await readFileBytes(file);
  if (!bytes) throw notFound("this file");
  return new Response(new Uint8Array(bytes), {
    headers: {
      "Content-Type": file.type,
      "Content-Length": String(bytes.length),
      "Content-Disposition": `${file.expiresAt ? "attachment" : "inline"}; filename*=UTF-8''${encodeURIComponent(file.name)}`,
      "Cache-Control": file.isPublic ? "public, max-age=31536000, immutable" : "private, no-store",
      "X-Robots-Tag": file.isPublic ? "all" : "noindex",
    },
  });
}

export async function filesById(tx: Executor, ids: (string | null | undefined)[]): Promise<Map<string, FileRow>> {
  const wanted = [...new Set(ids.filter((id): id is string => Boolean(id)))];
  const rows = wanted.length ? await tx.select().from(files).where(inArray(files.id, wanted)) : [];
  return new Map(rows.map((row) => [row.id, row]));
}

export const toPhotos = (photos: readonly StoredPhoto[], byId: Map<string, FileRow>): Photo[] => photos.flatMap(({ id, alt }) => (byId.has(id) ? [{ id, alt, url: publicUrl(byId.get(id)!) }] : []));

/** Keeps the id and the text of photos that were uploaded as public ones. The address a client sends is not used. */
export async function storePhotos(tx: Executor, photos: readonly Photo[]): Promise<StoredPhoto[]> {
  const byId = await filesById(tx, photos.map((photo) => photo.id));
  if (photos.some((photo) => !byId.get(photo.id)?.isPublic)) throw invalid("One of the photos is not there any more. Upload it again.");
  return photos.map(({ id, alt }) => ({ id, alt: alt.trim() }));
}
