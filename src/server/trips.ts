import "server-only";
import { and, asc, eq, inArray, ne, sql, type SQL } from "drizzle-orm";
import { listRows } from "@/lib/api/listRows";
import type { ListParams, Page } from "@/lib/api/list";
import type { Trip, TripAction, TripDetail, TripOptions, TripPairs, TripPatch, TripRow, TripSection, TripStatus } from "@/lib/api/schemas/trip";
import { blankTrip } from "@/lib/blankTrip";
import { cairoDate, formatDateRange } from "@/lib/dates";
import { formatEgp } from "@/lib/money";
import { followPrice } from "@/lib/plan";
import { missingIn } from "@/lib/tripCheck";
import { addAudit } from "./audit";
import { db, type Executor, type Tx } from "./db";
import { followSwitches } from "./documents";
import { serverEnv } from "./env";
import { conflict, invalid, notFound } from "./errors";
import { filesById, PDF, PHOTO, privateUrl, publicUrl, readForm, saveUpload, storePhotos, toPhotos } from "./files";
import { newId } from "./ids";
import { refreshWebsite } from "./jobs";
import { queueMessage } from "./messages";
import { schoolsById, staffById } from "./people";
import { bookings, families, files, payments, schools, staffUsers, trips, type StoredTerms } from "./schema";
import { can, type Staff } from "./session";
import { readSingleton } from "./singletons";

export type TripRecord = typeof trips.$inferSelect;
/** A trip as the editor knows it, plus what only the server uses. */
export interface LoadedTrip extends Trip {
  slug: string;
  row: TripRecord;
}

/** Someone with the scope "assigned" only sees the trips they manage (RBAC-01). */
export const tripScope = (staff: Staff): SQL | undefined => (staff.scope === "assigned" ? eq(trips.managerId, staff.user.id) : undefined);

/** Bookings that take a seat: paid ones, and the ones that still have time to pay. */
export const TAKES_SEAT = sql`${bookings.status} in ('held', 'confirmed')`;

export async function seatsByTrip(tx: Executor, ids?: string[]): Promise<Map<string, number>> {
  const rows = await tx
    .select({ tripId: bookings.tripId, seats: sql<number>`count(*)::int` })
    .from(bookings)
    .where(and(TAKES_SEAT, ids ? inArray(bookings.tripId, ids.length ? ids : [""]) : undefined))
    .groupBy(bookings.tripId);
  return new Map(rows.map((row) => [row.tripId, row.seats]));
}

const terms = (stored: StoredTerms | null | undefined) => (stored ? { version: stored.version, updatedAt: stored.updatedAt, fileName: stored.fileName } : null);
export const agencyTerms = async (tx: Executor) => (await readSingleton<StoredTerms>(tx, "agency-terms"))?.data ?? null;

const siteLink = (row: Pick<TripRecord, "slug" | "isSchoolOnly" | "code">) => {
  const url = new URL(`/trips/${row.slug}`, serverEnv().WEBSITE_ORIGIN);
  if (row.isSchoolOnly && row.code) url.searchParams.set("school", row.code);
  return url.href;
};

export async function loadTrips(tx: Executor, where?: SQL): Promise<LoadedTrip[]> {
  const rows = await tx.select().from(trips).where(where).orderBy(asc(trips.startDate), asc(trips.name));
  const [people, schoolNames, photos, seats, agency] = [
    await staffById(tx, rows.flatMap((row) => [row.managerId, row.reviewerId])),
    await schoolsById(tx, rows.map((row) => row.schoolId)),
    await filesById(tx, rows.flatMap((row) => row.photos.map((photo) => photo.id))),
    await seatsByTrip(tx, rows.map((row) => row.id)),
    await agencyTerms(tx),
  ];
  return rows.map((row) => {
    const { required, deadline, requireGuardian, schoolTerms } = row.documents;
    return {
      row,
      slug: row.slug,
      id: row.id,
      version: row.version,
      status: row.status,
      seatsBooked: seats.get(row.id) ?? 0,
      updatedAt: row.updatedAt.toISOString(),
      basics: { name: row.name, destination: row.destination, startDate: row.startDate, endDate: row.endDate, departureTime: row.departureTime, description: row.description, photos: toPhotos(row.photos, photos), manager: people.get(row.managerId ?? "") ?? null },
      itinerary: row.itinerary,
      pricing: row.pricing,
      payments: row.payments,
      documents: { required, deadline, reviewer: people.get(row.reviewerId ?? "") ?? null, agencyTerms: terms(agency), schoolTerms: terms(schoolTerms), requireGuardian },
      room: row.room,
      visibility: {
        audience: row.isSchoolOnly ? "school" : "public",
        school: schoolNames.get(row.schoolId ?? "") ?? null,
        code: row.code,
        privateLink: row.isSchoolOnly && row.code ? siteLink(row) : null,
        seats: row.seats,
        bookingClosesAt: row.bookingClosesAt?.toISOString() ?? null,
        showSpotsLeft: row.showSpotsLeft,
      },
    };
  });
}

export async function loadTrip(tx: Executor, id: string, staff?: Staff): Promise<LoadedTrip> {
  const [trip] = await loadTrips(tx, and(eq(trips.id, id), staff && tripScope(staff)));
  if (!trip) throw notFound("this trip");
  return trip;
}

const ACTIONS: Record<TripStatus, TripAction[]> = { draft: ["edit", "publish", "archive"], published: ["edit", "unpublish", "archive"], archived: ["restore"] };

async function toDetail(tx: Executor, staff: Staff, { slug: _slug, row, ...trip }: LoadedTrip): Promise<TripDetail> {
  const [{ signed }] = await tx.select({ signed: sql<number>`count(*)::int` }).from(bookings).where(and(eq(bookings.tripId, trip.id), TAKES_SEAT, eq(bookings.permission, "signed")));
  return {
    ...trip,
    missing: missingIn(trip),
    allowedActions: can(staff, "trips.manage") ? ACTIONS[trip.status] : [],
    siteUrl: trip.status === "published" ? siteLink(row) : null,
    slipsSigned: signed,
  };
}

export const getTrip = async (staff: Staff, id: string) => toDetail(db(), staff, await loadTrip(db(), id, staff));

export async function listTrips(staff: Staff, params: ListParams): Promise<Page<TripRow>> {
  const collected = await db().select({ tripId: bookings.tripId, amount: sql<number>`sum(${payments.amount})::int` }).from(payments).innerJoin(bookings, eq(bookings.id, payments.bookingId)).groupBy(bookings.tripId);
  const collectedBy = new Map(collected.map((row) => [row.tripId, row.amount]));
  const rows = (await loadTrips(db(), tripScope(staff))).map(
    ({ id, status, basics, visibility, seatsBooked }): TripRow => ({
      id,
      status,
      name: basics.name,
      destination: basics.destination,
      startDate: basics.startDate,
      endDate: basics.endDate,
      cover: basics.photos[0] ?? null,
      schoolName: visibility.audience === "school" ? (visibility.school?.name ?? null) : null,
      seats: visibility.seats,
      seatsBooked,
      collected: collectedBy.get(id) ?? 0,
      managerName: basics.manager?.name ?? null,
    }),
  );
  return listRows(rows, params, {
    search: (row) => [row.name, row.destination, row.schoolName],
    views: { published: (row) => row.status === "published", draft: (row) => row.status === "draft", archived: (row) => row.status === "archived" },
    sorts: {
      name: (row) => row.name,
      dates: (row) => row.startDate,
      school: (row) => row.schoolName,
      seats: (row) => (row.seats ? row.seatsBooked / row.seats : 0),
      collected: (row) => row.collected,
      manager: (row) => row.managerName,
    },
    defaultSort: "dates",
    date: (row) => row.startDate,
    totals: { collected: (row) => row.collected },
  });
}

export async function tripOptions(): Promise<TripOptions> {
  const people = await db().select({ id: staffUsers.id, name: staffUsers.name }).from(staffUsers).where(eq(staffUsers.status, "active")).orderBy(sql`lower(${staffUsers.name})`);
  const schoolRows = await db().select({ id: schools.id, name: schools.name, code: schools.code }).from(schools).orderBy(sql`lower(${schools.name})`);
  const destinations = await db().selectDistinct({ destination: trips.destination }).from(trips);
  return { schools: schoolRows, managers: people, reviewers: people, destinations: destinations.map((row) => row.destination).toSorted() };
}

/** "Fayoum Desert Escape" → "fayoum-desert-escape", with a number when another trip has it. */
async function newSlug(tx: Tx, name: string): Promise<string> {
  const base = name.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80) || "trip";
  const taken = new Set((await tx.select({ slug: trips.slug }).from(trips).where(sql`${trips.slug} like ${`${base}%`}`)).map((row) => row.slug));
  let slug = base;
  for (let number = 2; taken.has(slug); number++) slug = `${base}-${number}`;
  return slug;
}

export type NewTrip = Omit<Trip, "seatsBooked">;

export async function insertTrip(tx: Tx, trip: NewTrip): Promise<void> {
  await tx.insert(trips).values({ id: trip.id, slug: await newSlug(tx, trip.basics.name), ...(await toColumns(tx, trip, null)) });
}

export function createTrip(staff: Staff, input: { name: string; destination: string; startDate: string; endDate: string }): Promise<{ id: string }> {
  if (input.startDate < cairoDate()) throw invalid("This day has passed.");
  if (input.endDate < input.startDate) throw invalid("The last day is before the first.");
  return db().transaction(async (tx) => {
    const trip = blankTrip(newId("trp"), null, input);
    await insertTrip(tx, trip);
    await addAudit(tx, staff, { area: "trip", record: { id: trip.id, label: input.name }, action: "Trip added" });
    return { id: trip.id };
  });
}

/** The other way round from `loadTrips`. */
async function toColumns(tx: Tx, trip: NewTrip, before: TripRecord | null) {
  const { basics, itinerary, pricing, payments: pay, documents, room, visibility } = trip;
  return {
    name: basics.name,
    destination: basics.destination,
    startDate: basics.startDate,
    endDate: basics.endDate,
    departureTime: basics.departureTime,
    description: basics.description,
    photos: await storePhotos(tx, basics.photos),
    managerId: basics.manager?.id ?? null,
    itinerary,
    pricing,
    payments: pay,
    documents: { required: documents.required, deadline: documents.deadline, requireGuardian: documents.requireGuardian, schoolTerms: before?.documents.schoolTerms ?? null },
    reviewerId: documents.reviewer?.id ?? null,
    room,
    schoolId: visibility.school?.id ?? null,
    isSchoolOnly: visibility.audience === "school",
    code: visibility.code,
    seats: visibility.seats,
    bookingClosesAt: visibility.bookingClosesAt ? new Date(visibility.bookingClosesAt) : null,
    showSpotsLeft: visibility.showSpotsLeft,
  };
}

async function lockTrip(tx: Tx, staff: Staff, id: string, version: number): Promise<LoadedTrip> {
  await tx.select({ id: trips.id }).from(trips).where(eq(trips.id, id)).for("update");
  const trip = await loadTrip(tx, id, staff);
  if (trip.version !== version) throw conflict();
  return trip;
}

const touched = () => ({ version: sql`${trips.version} + 1`, updatedAt: sql`now()` });
const tagsOf = (slug: string) => ["trips", "site", `trip:${slug}`];

/** The website shows the free seats, so it hears about each one that is taken or given back. */
export async function seatsChanged(tx: Tx, tripId: string): Promise<void> {
  const [trip] = await tx.select({ slug: trips.slug }).from(trips).where(and(eq(trips.id, tripId), eq(trips.status, "published")));
  if (trip) await refreshWebsite(tx, tagsOf(trip.slug));
}

/** The rules that hold whatever the screen allows. */
async function check(tx: Tx, trip: NewTrip, seatsBooked: number) {
  const { basics, pricing, payments: pay, documents, visibility } = trip;
  if (!basics.name.trim() || !basics.destination.trim()) throw invalid("Give the trip a name and a destination.");
  if (basics.endDate < basics.startDate) throw invalid("The last day is before the first.");
  if (pricing.price < 0) throw invalid("The price must be above zero.");
  if (visibility.seats < seatsBooked) throw invalid(`${seatsBooked} seats are already booked.`);
  if (pricing.refundTiers.some((tier) => tier.percent < 0 || tier.percent > 100)) throw invalid("A refund is between 0% and 100%.");
  for (const discount of [pay.payInFullDiscount, pay.siblingDiscount]) {
    if (discount && (discount.value <= 0 || (discount.kind === "percent" ? discount.value > 100 : pricing.price > 0 && discount.value > pricing.price))) throw invalid("This discount is more than the price, or not above zero.");
  }
  if (visibility.code) {
    const [school] = await tx.select({ id: schools.id }).from(schools).where(and(eq(schools.code, visibility.code), ne(schools.id, visibility.school?.id ?? "")));
    if (school) throw invalid(`Another school uses the code ${visibility.code}.`);
  }
  const people = await staffById(tx, [basics.manager?.id ?? null, documents.reviewer?.id ?? null]);
  for (const person of [basics.manager, documents.reviewer]) if (person && !people.has(person.id)) throw notFound("this person");
  // What families can already see has to stay complete.
  const [missing] = trip.status === "published" ? missingIn(trip) : [];
  if (missing) throw invalid(missing.message);
}

export function saveTrip<S extends TripSection>(staff: Staff, id: string, section: S, version: number, values: TripPatch[S]): Promise<TripDetail> {
  return db().transaction(async (tx) => {
    const trip = await lockTrip(tx, staff, id, version);
    const next: NewTrip = { ...trip, [section]: { ...trip[section], ...values } };
    if (section === "visibility") {
      const { visibility } = next;
      const wanted = visibility.audience === "school" ? visibility.school?.id : undefined;
      const [school] = wanted ? await tx.select().from(schools).where(eq(schools.id, wanted)) : [];
      if (wanted && !school) throw notFound("this school");
      next.visibility = { ...visibility, school: school ? { id: school.id, name: school.name } : null, code: school ? visibility.code || school.code : null };
    }
    // Only an upload changes the terms.
    if (section === "documents") next.documents = { ...next.documents, agencyTerms: trip.documents.agencyTerms, schoolTerms: trip.documents.schoolTerms };
    if (section === "pricing" && next.payments.deposit) next.payments = { ...next.payments, installments: followPrice(next.pricing.price, next.payments.installments) };
    await check(tx, next, trip.seatsBooked);
    await tx.update(trips).set({ ...(await toColumns(tx, next, trip.row)), ...touched() }).where(eq(trips.id, id));

    const [before, after] = [trip.pricing.price, next.pricing.price];
    const what = before === after ? { action: `${section[0].toUpperCase()}${section.slice(1)} changed` } : { action: "Price", before: formatEgp(before), after: formatEgp(after) };
    await addAudit(tx, staff, { area: "trip", record: { id, label: next.basics.name }, ...what });
    if (trip.basics.manager?.id !== next.basics.manager?.id) await addAudit(tx, staff, { area: "trip", record: { id, label: next.basics.name }, action: "Trip manager", before: trip.basics.manager?.name, after: next.basics.manager?.name });
    if (trip.basics.startDate !== next.basics.startDate || trip.basics.endDate !== next.basics.endDate) await tellNewDates(tx, id);
    if (section === "documents") await followSwitches(tx, id, next.documents);
    if (trip.status === "published") await refreshWebsite(tx, tagsOf(trip.slug));
    // Someone who gives their own trip away still gets the answer to their save.
    return toDetail(tx, staff, await loadTrip(tx, id));
  });
}

/** Everyone who has a seat hears about new dates. */
async function tellNewDates(tx: Tx, id: string): Promise<void> {
  const list = await tx.select({ id: bookings.id, name: bookings.travellerName, booker: families.firstName, phone: families.phone, trip: trips.name, start: trips.startDate, end: trips.endDate }).from(bookings).innerJoin(trips, eq(trips.id, bookings.tripId)).innerJoin(families, eq(families.id, bookings.familyId)).where(and(eq(bookings.tripId, id), TAKES_SEAT));
  for (const item of list) await queueMessage(tx, { templateId: "tpl-dates", to: item.phone, bookingId: item.id, fields: { booker_name: item.booker, traveller_name: item.name, trip_name: item.trip, trip_dates: formatDateRange(item.start, item.end) } });
}

const STATUS: Record<TripStatus, string> = { draft: "Draft", published: "Published", archived: "Archived" };
const NEXT = { publish: "published", unpublish: "draft", archive: "archived", restore: "draft" } as const;

export function setTripStatus(staff: Staff, id: string, action: keyof typeof NEXT, version: number): Promise<TripDetail> {
  return db().transaction(async (tx) => {
    const trip = await lockTrip(tx, staff, id, version);
    if (!ACTIONS[trip.status].includes(action)) throw invalid(`This trip is ${STATUS[trip.status].toLowerCase()} now, so this is not possible.`);
    if (action === "publish" && missingIn(trip).length) throw invalid("Some sections are not finished yet.");
    const status = NEXT[action];
    await tx.update(trips).set({ status, ...touched() }).where(eq(trips.id, id));
    await addAudit(tx, staff, { area: "trip", record: { id, label: trip.basics.name }, action: "Status", before: STATUS[trip.status], after: STATUS[status] });
    await refreshWebsite(tx, tagsOf(trip.slug));
    return toDetail(tx, staff, await loadTrip(tx, id));
  });
}

export async function uploadTripPhoto(staff: Staff, id: string, request: Request) {
  await loadTrip(db(), id, staff);
  const file = await saveUpload(db(), (await readForm(request)).get("file"), PHOTO, true);
  return { id: file.id, url: publicUrl(file), alt: "" };
}

export async function uploadSchoolTerms(staff: Staff, id: string, request: Request): Promise<TripDetail> {
  const form = await readForm(request);
  return db().transaction(async (tx) => {
    const trip = await lockTrip(tx, staff, id, Number(form.get("version")));
    const file = await saveUpload(tx, form.get("file"), PDF, false);
    const { schoolTerms: last } = trip.row.documents;
    const next: StoredTerms = { version: String(Number(last?.version ?? 0) + 1), updatedAt: new Date().toISOString(), fileName: file.name, fileId: file.id };
    await tx.update(trips).set({ documents: { ...trip.row.documents, schoolTerms: next }, ...touched() }).where(eq(trips.id, id));
    await addAudit(tx, staff, { area: "trip", record: { id, label: trip.basics.name }, action: "School terms", before: last && `Version ${last.version}`, after: `Version ${next.version}` });
    if (trip.status === "published") await refreshWebsite(tx, tagsOf(trip.slug));
    return toDetail(tx, staff, await loadTrip(tx, id));
  });
}

export async function termsUrl(staff: Staff, id: string, kind: "agency" | "school"): Promise<{ url: string }> {
  const trip = await loadTrip(db(), id, staff);
  const stored = kind === "agency" ? await agencyTerms(db()) : trip.row.documents.schoolTerms;
  const [file] = stored ? await db().select().from(files).where(eq(files.id, stored.fileId)) : [];
  if (!file) throw invalid("There is no file yet.");
  return { url: privateUrl(file) };
}

/** Room with a friend: who has a match, who waits for an answer, and who picked nobody (DSH-88). */
export async function tripPairs(staff: Staff, id: string): Promise<TripPairs> {
  await loadTrip(db(), id, staff);
  const people = await db().select({ id: bookings.id, name: bookings.travellerName, pick: bookings.roomPick }).from(bookings).where(and(eq(bookings.tripId, id), TAKES_SEAT)).orderBy(asc(bookings.number));
  const byId = new Map(people.map((person) => [person.id, person]));
  const friendOf = (person: (typeof people)[number]) => byId.get(person.pick ?? "");
  const isMatched = (person: (typeof people)[number]) => friendOf(person)?.pick === person.id;
  return {
    matched: people.filter((person) => isMatched(person) && person.id < person.pick!).map((person) => ({ id: person.id, names: [person.name, friendOf(person)!.name] })),
    waiting: people.filter((person) => friendOf(person) && !isMatched(person)).map((person) => ({ id: person.id, name: person.name, friend: friendOf(person)!.name })),
    none: people.filter((person) => !friendOf(person)).map(({ id: booking, name }) => ({ id: booking, name })),
  };
}
