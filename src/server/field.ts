import "server-only";
import { and, asc, desc, eq, gte, inArray, like, sql } from "drizzle-orm";
import type { AlbumPhoto, Arrival, ArrivalInput, FieldTrip, Roster, Scan } from "@/lib/api/schemas/field";
import { addDays, cairoDate, formatDateRange } from "@/lib/dates";
import { formatPhone } from "@/lib/phone";
import { getStatus } from "@/lib/statuses";
import { addAudit } from "./audit";
import { anyOf, codeOf, loadBookings, type LoadedBooking } from "./bookings";
import { db, type Executor, type Tx } from "./db";
import { invalid, notFound } from "./errors";
import { familyName } from "./family-session";
import { absoluteUrl, deleteFiles, filesById, PHOTO, privateUrl, readForm, saveUpload } from "./files";
import { fillMessage, queueMessage } from "./messages";
import { Pdf } from "./pdf";
import { albumPhotos, bookings, messages, scans, trips, tripUpdates, places, units } from "./schema";
import type { Staff } from "./session";
import { tripScope } from "./trips";
import { assertWhatsApp } from "./whatsapp";

const TRIP = {
  id: trips.id,
  name: trips.name,
  destination: trips.destination,
  startDate: trips.startDate,
  endDate: trips.endDate,
  departureTime: trips.departureTime,
  travellers: sql<number>`(select count(*)::int from bookings b where b.trip_id = trips.id and b.status = 'confirmed')`,
};

/** The trips that are on now or come next. A trip stays for three days after its end, for the last photos. */
export async function fieldTrips(staff: Staff): Promise<FieldTrip[]> {
  return db().select(TRIP).from(trips).where(and(eq(trips.status, "published"), gte(trips.endDate, addDays(cairoDate(), -3)), tripScope(staff))).orderBy(asc(trips.startDate), asc(trips.name));
}

async function findTrip(tx: Executor, staff: Staff, id: string): Promise<FieldTrip> {
  const [trip] = await tx.select(TRIP).from(trips).where(and(eq(trips.id, id), tripScope(staff)));
  if (!trip) throw notFound("this trip");
  return trip;
}

/** Everyone who paid for a seat, by name. */
const whoGoes = async (tx: Executor, tripId: string) => (await loadBookings(tx, and(eq(bookings.tripId, tripId), eq(bookings.status, "confirmed")))).toSorted((a, b) => a.row.travellerName.localeCompare(b.row.travellerName));

async function placesOf(tx: Executor, tripId: string) {
  const list = await tx.select({ bookingId: places.bookingId, kind: places.kind, seat: places.seat, name: units.name }).from(places).innerJoin(units, eq(units.id, places.unitId)).where(eq(units.tripId, tripId));
  return new Map(list.map(({ bookingId, kind, seat, name }) => [`${kind}:${bookingId}`, seat ? `${name}, seat ${seat}` : name]));
}

/** The last scan of each traveller at each stop, whatever order the phones sent them in. */
async function latestScans(tx: Executor, tripId: string): Promise<Scan[]> {
  const rows = await tx.selectDistinctOn([scans.stop, scans.bookingId]).from(scans).where(eq(scans.tripId, tripId)).orderBy(scans.stop, scans.bookingId, desc(scans.scannedAt), desc(scans.id));
  return rows.map(({ id, bookingId, stop, present, scannedAt }) => ({ id, bookingId, stop, present, at: scannedAt.toISOString() }));
}

/** One answer with everything the phone keeps for a day without signal (OFF-01, OFF-10). */
export async function getRoster(staff: Staff, tripId: string): Promise<Roster> {
  const trip = await findTrip(db(), staff, tripId);
  const where = await placesOf(db(), tripId);
  return {
    trip,
    travellers: (await whoGoes(db(), tripId)).map(({ row, schoolName, family }) => ({
      id: row.id,
      code: codeOf(row),
      name: row.travellerName,
      grade: row.grade,
      school: schoolName,
      booker: { name: familyName(family), phone: family.phone },
      emergency: row.emergency,
      health: { dietary: row.health.dietary, medical: row.health.medical, requests: row.health.requests },
      permission: row.permission,
      room: where.get(`rooms:${row.id}`) ?? null,
      bus: where.get(`buses:${row.id}`) ?? null,
      photoConsent: row.photoConsent,
    })),
    scans: await latestScans(db(), tripId),
    at: new Date().toISOString(),
  };
}

/** Scans made with or without signal. Sending the same batch again changes nothing (OFF-11). */
export async function saveScans(staff: Staff, tripId: string, list: Scan[]) {
  await findTrip(db(), staff, tripId);
  const known = new Set((await db().select({ id: bookings.id }).from(bookings).where(and(eq(bookings.tripId, tripId), eq(bookings.status, "confirmed"), anyOf(bookings.id, list.map((scan) => scan.bookingId))))).map((row) => row.id));
  const good = list.filter((scan) => known.has(scan.bookingId));
  // A phone with a wrong clock must not win over every later scan.
  const latest = Date.now() + 60_000;
  if (good.length) await db().insert(scans).values(good.map(({ at, ...scan }) => ({ ...scan, tripId, scannedAt: new Date(Math.min(Date.parse(at), latest)), by: staff.user.name }))).onConflictDoNothing();
  return { scans: await latestScans(db(), tripId), refused: list.filter((scan) => !known.has(scan.bookingId)).map(({ id }) => ({ id, reason: "This traveller is not on this trip any more." })) };
}

const isEmpty = (text: string) => !text.trim() || /^(none|no|nothing)$/i.test(text.trim());

/** Who goes, who to call, what to watch for, where they sleep and sit (OFF-02, UX-42). */
export async function tripSheet(staff: Staff, tripId: string): Promise<Uint8Array> {
  const { trip, travellers } = await getRoster(staff, tripId);
  const pdf = await Pdf.start("Trip sheet", [trip.name, formatDateRange(trip.startDate, trip.endDate)], { landscape: true });
  const text = (label: string, width = 20) => ({ label, kind: "text" as const, width });
  pdf.figures([
    { label: "Travellers", value: String(travellers.length) },
    { label: "Leaves at", value: trip.departureTime ?? "Not set" },
    { label: "With medical notes", value: String(travellers.filter(({ health }) => !isEmpty(health.medical)).length) },
    { label: "With food needs", value: String(travellers.filter(({ health }) => !isEmpty(health.dietary)).length) },
  ]);
  const care = travellers.filter(({ health }) => [health.medical, health.dietary, health.requests].some((note) => !isEmpty(note)));
  const note = (value: string) => (isEmpty(value) ? null : value);
  pdf.heading("Health, food and requests");
  await pdf.table([text("Traveller"), text("Medical"), text("Food"), text("Requests"), text("Emergency contact"), text("Phone")], care.map(({ name, health, emergency }) => [name, note(health.medical), note(health.dietary), note(health.requests), emergency.name, formatPhone(emergency.phone)]), { empty: "Nobody wrote anything." });
  pdf.heading("Everyone");
  await pdf.table([text("Traveller"), text("Code"), text("Grade"), text("Room"), text("Bus"), text("Emergency contact"), text("Phone"), text("Booked by"), text("Phone")], travellers.map((person) => [person.name, person.code, person.grade, person.room, person.bus, person.emergency.name, formatPhone(person.emergency.phone), person.booker.name, formatPhone(person.booker.phone)]));
  const unsigned = travellers.filter((person) => person.permission !== "signed");
  if (unsigned.length) {
    pdf.heading("Permission slip is missing");
    await pdf.table([text("Traveller"), text("Status")], unsigned.map((person) => [person.name, getStatus("permission", person.permission).label]));
  }
  return pdf.finish();
}

const TITLES: Record<ArrivalInput["kind"], { title: string; templateId: string }> = {
  arrived: { title: "Arrived safely", templateId: "tpl-arrived" },
  leaving: { title: "On the way back", templateId: "tpl-leaving" },
  custom: { title: "News from the trip", templateId: "tpl-trip-update" },
};

export async function listArrivals(staff: Staff, tripId: string): Promise<Arrival[]> {
  await findTrip(db(), staff, tripId);
  const updates = await db().select().from(tripUpdates).where(eq(tripUpdates.tripId, tripId)).orderBy(desc(tripUpdates.postedAt));
  if (!updates.length) return [];
  const update = sql<string>`split_part(${messages.onceKey}, ':', 2)`;
  const counts = await db().select({ update, status: messages.status, count: sql<number>`count(*)::int` }).from(messages).where(and(like(messages.onceKey, "arrival:%"), inArray(update, updates.map(({ id }) => id)))).groupBy(update, messages.status);
  const count = (id: string, status: string) => counts.find((row) => row.update === id && row.status === status)?.count ?? 0;
  return updates.map(({ id, kind, title, body, by, postedAt }) => ({ id, kind, title, body, by, at: postedAt.toISOString(), sent: count(id, "sent"), waiting: count(id, "waiting"), failed: count(id, "failed") }));
}

/** One WhatsApp for each family on the trip, and the same words in My trips (OFF-03). The phone makes the id, so a retry sends nothing twice (OFF-13). */
export async function sendArrival(staff: Staff, tripId: string, { id, kind, text, isPublic }: ArrivalInput): Promise<Arrival[]> {
  assertWhatsApp();
  if (kind === "custom" && !text) throw invalid("Write the message first.", { text: "Write the message first." });
  await db().transaction(async (tx) => {
    const trip = await findTrip(tx, staff, tripId);
    const { title, templateId } = TITLES[kind];
    const fields = { trip_name: trip.name, trip_dates: formatDateRange(trip.startDate, trip.endDate), message: text };
    const body = kind === "custom" ? text : (await fillMessage(tx, templateId, fields)).body;
    const [added] = await tx.insert(tripUpdates).values({ id, tripId, kind, title, body, isPublic: kind === "custom" && isPublic, by: staff.user.name }).onConflictDoNothing().returning({ id: tripUpdates.id });
    if (!added) return;
    // Brothers and sisters have one phone.
    const families = Map.groupBy(await whoGoes(tx, tripId), ({ family }) => family.id);
    for (const [familyId, [{ row, family }]] of families) await queueMessage(tx, { templateId, to: family.phone, fields, bookingId: row.id, name: title, onceKey: `arrival:${id}:${familyId}` });
    await addAudit(tx, staff, { area: "trip", record: { id: tripId, label: trip.name }, action: "Message to all families", after: body });
  });
  return listArrivals(staff, tripId);
}

export async function listAlbum(staff: Staff, tripId: string): Promise<AlbumPhoto[]> {
  await findTrip(db(), staff, tripId);
  const list = await db().select().from(albumPhotos).where(eq(albumPhotos.tripId, tripId)).orderBy(desc(albumPhotos.createdAt), desc(albumPhotos.id));
  const byId = await filesById(db(), list.map((photo) => photo.fileId));
  return list.map(({ id, fileId, bookingIds, createdAt }) => ({ id, url: privateUrl(byId.get(fileId)!), bookingIds, at: createdAt.toISOString() }));
}

async function assertOnTrip(tx: Executor, tripId: string, ids: string[]): Promise<void> {
  const [{ found }] = await tx.select({ found: sql<number>`count(*)::int` }).from(bookings).where(and(eq(bookings.tripId, tripId), anyOf(bookings.id, ids)));
  if (found !== new Set(ids).size) throw invalid("Someone in this photo is not on this trip. Choose again.");
}

/** The phone sends the photo and a copy that is too small to recognise anyone. So a photo is never blurred only on the screen (OFF-05). */
export async function addPhoto(staff: Staff, tripId: string, request: Request): Promise<AlbumPhoto[]> {
  const form = await readForm(request);
  const id = String(form.get("id") ?? "");
  if (!/^[\w-]{8,64}$/.test(id)) throw invalid("Choose a photo and try again.");
  const blurred = form.get("blurred");
  if (!(blurred instanceof File) || blurred.size > 8 * 1024) throw invalid("Choose a photo and try again.");
  const ids = form.getAll("bookingIds").map(String);
  await findTrip(db(), staff, tripId);
  await assertOnTrip(db(), tripId, ids);
  await db().transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${id}))`);
    if ((await tx.select({ id: albumPhotos.id }).from(albumPhotos).where(eq(albumPhotos.id, id))).length) return;
    const file = await saveUpload(tx, form.get("file"), PHOTO, false);
    const small = await saveUpload(tx, blurred, PHOTO, false);
    await tx.insert(albumPhotos).values({ id, tripId, fileId: file.id, blurredFileId: small.id, bookingIds: [...new Set(ids)] });
  });
  return listAlbum(staff, tripId);
}

async function findPhoto(tx: Tx, staff: Staff, tripId: string, id: string) {
  await findTrip(tx, staff, tripId);
  const [photo] = await tx.select().from(albumPhotos).where(and(eq(albumPhotos.id, id), eq(albumPhotos.tripId, tripId))).for("update");
  if (!photo) throw notFound("this photo");
  return photo;
}

export async function tagPhoto(staff: Staff, tripId: string, id: string, ids: string[]): Promise<AlbumPhoto[]> {
  await db().transaction(async (tx) => {
    await findPhoto(tx, staff, tripId, id);
    await assertOnTrip(tx, tripId, ids);
    await tx.update(albumPhotos).set({ bookingIds: [...new Set(ids)] }).where(eq(albumPhotos.id, id));
  });
  return listAlbum(staff, tripId);
}

export async function removePhoto(staff: Staff, tripId: string, id: string): Promise<AlbumPhoto[]> {
  await db().transaction(async (tx) => {
    const { fileId, blurredFileId } = await findPhoto(tx, staff, tripId, id);
    await tx.delete(albumPhotos).where(eq(albumPhotos.id, id));
    await deleteFiles(tx, [fileId, blurredFileId]);
  });
  return listAlbum(staff, tripId);
}

/** The news and the photos of the trip of one booking, as the website shows them in My trips (WEB-75). */
export async function tripMoments(booking: LoadedBooking, isOwn: boolean) {
  const { row, trip } = booking;
  if (row.status !== "confirmed") return { updates: [], photos: [], photoConsent: row.photoConsent };
  const updates = await db().select().from(tripUpdates).where(eq(tripUpdates.tripId, trip.id)).orderBy(desc(tripUpdates.postedAt));
  const album = await db().select().from(albumPhotos).where(eq(albumPhotos.tripId, trip.id)).orderBy(desc(albumPhotos.createdAt), desc(albumPhotos.id));
  const tagged = [...new Set(album.flatMap((photo) => photo.bookingIds))];
  const people = tagged.length ? await db().select({ id: bookings.id, familyId: bookings.familyId, photoConsent: bookings.photoConsent }).from(bookings).where(anyOf(bookings.id, tagged)) : [];
  const hidden = new Set(people.filter((person) => !person.photoConsent && !(isOwn && person.familyId === row.familyId)).map((person) => person.id));
  const byId = await filesById(db(), album.flatMap((photo) => [photo.fileId, photo.blurredFileId]));
  return {
    updates: updates.map(({ id, postedAt, title, body }) => ({ id, postedAt: postedAt.toISOString(), title, body })),
    photos: album.map(({ id, fileId, blurredFileId, bookingIds }) => {
      const consent = !bookingIds.some((person) => hidden.has(person));
      return { id, url: absoluteUrl(privateUrl(byId.get(consent ? fileId : blurredFileId)!)), alt: `Photo from ${trip.name}`, consent };
    }),
    photoConsent: row.photoConsent,
  };
}
