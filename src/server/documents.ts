import "server-only";
import { and, eq, isNotNull, sql } from "drizzle-orm";
import { listRows } from "@/lib/api/listRows";
import type { ListParams, Page } from "@/lib/api/list";
import type { BulkResult } from "@/lib/api/schemas/bulk";
import type { DocumentDetail, DocumentRow, Side } from "@/lib/api/schemas/document";
import { ApiError } from "@/lib/api/errors";
import { addDays, cairoDate } from "@/lib/dates";
import { addAudit } from "./audit";
import { addHistory, bookingScope, isActive, loadBooking, loadBookings, lockBooking, type LoadedBooking } from "./bookings";
import { db, type Executor, type Tx } from "./db";
import { invalid, notFound } from "./errors";
import type { Family } from "./family-session";
import { deleteFiles, filesById, ID_FILE, privateUrl, readForm, saveUpload } from "./files";
import { queueMessage } from "./messages";
import { toUpload } from "./my-bookings";
import { bookerOf, messageFields, websiteUrl } from "./payments";
import { countTry } from "./rate-limit";
import { bookings, documents, trips } from "./schema";
import type { Staff } from "./session";
import { getSettings } from "./settings";

const wasSent = isNotNull(documents.submittedAt);

/** The bookings that sent an ID. */
const sent = (staff: Staff) => loadBookings(db(), and(sql`exists (select 1 from ${documents} where ${documents.bookingId} = ${bookings.id} and ${wasSent})`, bookingScope(staff)));

function toRow({ row, trip, document }: LoadedBooking): DocumentRow {
  return {
    id: document.id,
    bookingId: row.id,
    travellerName: row.travellerName,
    type: document.type,
    status: document.status,
    resubmitted: document.resubmitted,
    tripId: trip.id,
    tripName: trip.name,
    submittedAt: document.submittedAt!.toISOString(),
    deadline: trip.documents.deadline,
    // Nothing reads the photos yet, so a person looks at each one (design 9.4, Q2).
    checks: null,
    rejectionReason: document.status === "rejected" ? (document.rejection?.reason ?? null) : null,
    reviewedBy: document.reviewedBy,
    reviewedAt: document.reviewedAt?.toISOString() ?? null,
  };
}

async function toDetail(tx: Executor, booking: LoadedBooking): Promise<DocumentDetail> {
  const { row, document, schoolName } = booking;
  const byId = await filesById(tx, [document.frontId, document.backId]);
  const side = (name: Side, id: string | null) => {
    const file = byId.get(id ?? "");
    return file ? [{ side: name, url: privateUrl(file), kind: file.type === "application/pdf" ? ("pdf" as const) : ("image" as const) }] : [];
  };
  return {
    ...toRow(booking),
    version: row.version,
    files: [...side("front", document.frontId), ...side("back", document.backId)],
    traveller: { name: row.travellerName, dateOfBirth: row.dateOfBirth, idNumber: row.idNumber, grade: row.grade, schoolName },
    rejectedSides: document.status === "rejected" ? (document.rejection?.sides ?? []) : [],
  };
}

export const listDocuments = async (staff: Staff, params: ListParams): Promise<Page<DocumentRow>> =>
  listRows((await sent(staff)).map(toRow), params, {
    search: (row) => [row.travellerName, row.tripName],
    filters: { trip: (row, value) => row.tripId === value, type: (row, value) => row.type === value },
    views: { submitted: (row) => row.status === "submitted", approved: (row) => row.status === "approved", rejected: (row) => row.status === "rejected" },
    sorts: { name: (row) => row.travellerName, trip: (row) => row.tripName, uploaded: (row) => row.submittedAt, deadline: (row) => row.deadline, reviewed: (row) => row.reviewedAt },
    defaultSort: "uploaded",
    date: (row) => cairoDate(new Date(row.submittedAt)),
  });

/** Every waiting upload, the oldest first (DSH-60). */
export async function documentQueue(staff: Staff): Promise<{ ids: string[] }> {
  const waiting = (await sent(staff)).filter(({ document }) => document.status === "submitted");
  return { ids: waiting.toSorted((a, b) => a.document.submittedAt!.getTime() - b.document.submittedAt!.getTime()).map(({ document }) => document.id) };
}

async function bookingOf(tx: Executor, id: string): Promise<string> {
  const [found] = await tx.select({ bookingId: documents.bookingId }).from(documents).where(and(eq(documents.id, id), wasSent));
  if (!found) throw notFound("this upload");
  return found.bookingId;
}

export const getDocument = async (staff: Staff, id: string) => toDetail(db(), await loadBooking(db(), await bookingOf(db(), id), bookingScope(staff)));

export function reviewDocument(staff: Staff, id: string, version: number, rejection: { reason: string; sides: Side[] } | null): Promise<DocumentDetail> {
  return db().transaction(async (tx) => {
    const booking = await lockBooking(tx, staff, await bookingOf(tx, id), version);
    const { document, row, family } = booking;
    if (document.status !== "submitted") throw invalid("Someone has already reviewed this upload.");
    if (rejection && document.type === "passport" && rejection.sides.includes("back")) throw invalid("A passport has one page.");
    await tx.update(documents).set({ status: rejection ? "rejected" : "approved", rejection, reviewedBy: staff.user.name, reviewedAt: new Date() }).where(eq(documents.id, id));
    await addHistory(tx, staff, booking, { action: "ID", before: "Waiting review", after: rejection ? "Rejected" : "Approved", reason: rejection?.reason });
    if (rejection) await queueMessage(tx, { templateId: "tpl-id-rejected", to: family.phone, bookingId: row.id, fields: { ...messageFields(booking), reason: rejection.reason.replace(/[.\s]+$/, ""), link: websiteUrl(`/my/id-upload?booking=${row.id}`) } });
    return toDetail(tx, await loadBooking(tx, row.id));
  });
}

/** Only uploads that were checked and match are approved together (DSH-62). The rest say that they need a look. */
export async function approveMany(staff: Staff, ids: string[]): Promise<BulkResult> {
  const byId = new Map((await sent(staff)).map((booking) => [booking.document.id, booking]));
  return { done: [], failed: ids.flatMap((id) => (byId.has(id) ? [{ id, name: byId.get(id)!.row.travellerName, reason: "Open it and check it by hand" }] : [])) };
}

/** POST /bookings/:id/documents: one side at a time. It goes to staff when every side is there (WEB-90..93). */
export async function uploadDocument(family: Family, request: Request) {
  await countTry(`upload:${family.id}`, 60);
  const form = await readForm(request);
  const type = form.get("type");
  const side = form.get("side");
  if ((type !== "national_id" && type !== "passport") || (side !== "front" && side !== "back") || (type === "passport" && side === "back")) throw invalid("Choose the document and the side again.");
  return db().transaction(async (tx) => {
    const id = String(form.get("travellerId"));
    await loadBooking(tx, id, eq(bookings.familyId, family.id));
    const booking = await lockBooking(tx, null, id);
    const { document, row } = booking;
    if (!isActive(row) || document.status === "not_required") throw invalid("This booking does not need an ID.");
    if (document.status === "approved" || document.status === "submitted") throw new ApiError(409, "already_sent", document.status === "approved" ? "This ID is already approved." : "We already have this ID and are looking at it.");
    const isRetake = document.status === "rejected";
    if (isRetake && (type !== document.type || !document.rejection!.sides.includes(side))) throw invalid("Only retake the side that we asked for.");

    const file = await saveUpload(tx, form.get("file"), ID_FILE, false);
    // Another kind of document starts again, so a passport never keeps the back of a card.
    const kept = type === document.type ? document : { frontId: null, backId: null };
    const next = { frontId: side === "front" ? file.id : kept.frontId, backId: side === "back" ? file.id : kept.backId };
    const left = isRetake ? document.rejection!.sides.filter((item) => item !== side) : (type === "passport" ? (["front"] as const) : (["front", "back"] as const)).filter((item) => !next[`${item}Id`]);
    const isDone = left.length === 0;
    await tx
      .update(documents)
      .set({ type, ...next, ...(isDone ? { status: "submitted", submittedAt: new Date(), rejection: null, resubmitted: document.resubmitted || isRetake, reviewedBy: null, reviewedAt: null } : isRetake ? { rejection: { ...document.rejection!, sides: left } } : {}) })
      .where(eq(documents.id, document.id));
    await deleteFiles(tx, [document.frontId, document.backId].filter((old): old is string => old !== null && old !== next.frontId && old !== next.backId));
    if (isDone) await addHistory(tx, bookerOf(booking), booking, { action: "ID", after: isRetake ? "Sent again" : "Sent" });
    const saved = await loadBooking(tx, id);
    return toUpload(saved, await filesById(tx, [saved.document.frontId, saved.document.backId]));
  });
}

/** The switches of the trip count for the people who are already booked (DSH-90). */
export async function followSwitches(tx: Tx, tripId: string, { required, requireGuardian }: { required: boolean; requireGuardian: boolean }): Promise<void> {
  const active = sql`${bookings.tripId} = ${tripId} and ${bookings.status} in ('held', 'confirmed')`;
  const [from, to] = required ? (["not_required", "missing"] as const) : (["missing", "not_required"] as const);
  await tx.update(documents).set({ status: to }).where(and(eq(documents.status, from), sql`${documents.bookingId} in (select id from ${bookings} where ${active})`));
  // Nobody waits for a guardian that the trip does not ask for any more.
  if (!requireGuardian) await tx.update(bookings).set({ permission: "signed", version: sql`${bookings.version} + 1` }).where(and(active, eq(bookings.permission, "awaiting_guardian")));
}

/** ID photos go away some days after the trip, as Settings says (WEB-94). */
export async function deleteOldDocuments(): Promise<number> {
  const { retentionDays } = await getSettings();
  const over = await db()
    .select({ tripId: trips.id, name: trips.name, id: documents.id, frontId: documents.frontId, backId: documents.backId })
    .from(documents)
    .innerJoin(bookings, eq(bookings.id, documents.bookingId))
    .innerJoin(trips, eq(trips.id, bookings.tripId))
    .where(and(sql`${trips.endDate} < ${addDays(cairoDate(), -retentionDays)}`, sql`(${documents.frontId} is not null or ${documents.backId} is not null)`));
  for (const [tripId, list] of Map.groupBy(over, (item) => item.tripId)) {
    await db().transaction(async (tx) => {
      await tx.update(documents).set({ frontId: null, backId: null }).where(sql`${documents.id} = any(${sql.param(list.map((item) => item.id))}::text[])`);
      await deleteFiles(tx, list.flatMap((item) => [item.frontId, item.backId]).filter((id): id is string => id !== null));
      await addAudit(tx, null, { area: "trip", record: { id: tripId, label: list[0].name }, action: "ID photos deleted", after: `${list.length} travellers`, reason: `${retentionDays} days after the trip` });
    });
  }
  return over.length;
}
