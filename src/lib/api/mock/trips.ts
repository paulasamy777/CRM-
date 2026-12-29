import { blankTrip } from "../../blankTrip";
import { cairoDate } from "../../dates";
import { formatEgp } from "../../money";
import { followPrice } from "../../plan";
import { missingIn } from "../../tripCheck";
import type { AdminApi } from "../http";
import type { Trip, TripAction, TripDetail, TripRow, TripStatus } from "../schemas/trip";
import { addAudit, checkVersion, db, newId, seatsBooked, takesSeat, type TripRecord } from "./db";
import { now } from "./db/clock";
import { AGENCY_TERMS } from "./db/trips";
import { invalid, listRows, mustFind, respond } from "./runtime";
import { currentMockStaff } from "./session";

const find = (id: string) => mustFind(db().trips, id, "this trip");
const bookingsOf = (id: string) => db().bookings.filter((booking) => booking.tripId === id && takesSeat(booking));

function toRow(trip: TripRecord): TripRow {
  const { id, status, basics, visibility } = trip;
  const bookings = new Set(db().bookings.filter((booking) => booking.tripId === id).map((booking) => booking.id));
  return {
    id,
    status,
    name: basics.name,
    destination: basics.destination,
    startDate: basics.startDate,
    endDate: basics.endDate,
    cover: basics.photos[0] ?? null,
    schoolName: visibility.audience === "school" ? (visibility.school?.name ?? null) : null,
    seats: visibility.seats,
    seatsBooked: seatsBooked(id),
    collected: db().payments.filter((payment) => bookings.has(payment.bookingId)).reduce((sum, payment) => sum + payment.amount, 0),
    managerName: basics.manager?.name ?? null,
  };
}

function toDetail(trip: TripRecord): TripDetail {
  const booked = seatsBooked(trip.id);
  const actions: Record<TripStatus, TripAction[]> = { draft: ["edit", "publish", "archive"], published: ["edit", "unpublish", "archive"], archived: ["restore"] };
  return {
    ...trip,
    seatsBooked: booked,
    missing: missingIn(trip),
    allowedActions: currentMockStaff().permissions.includes("trips.manage") ? actions[trip.status] : [],
    siteUrl: trip.status === "published" ? (trip.visibility.privateLink ?? `https://tripit.example/trips/${trip.id.replace(/^trp-/, "")}`) : null,
    slipsSigned: bookingsOf(trip.id).filter((booking) => booking.permission.status === "signed").length,
  };
}

const touch = (trip: TripRecord) => {
  trip.version += 1;
  trip.updatedAt = now();
};

/** The rules the real server keeps, whatever the screen allows. */
function validate(trip: TripRecord) {
  const { basics, pricing, visibility } = trip;
  if (!basics.name.trim()) throw invalid("Give the trip a name.");
  if (basics.endDate < basics.startDate) throw invalid("The last day is before the first.");
  if (pricing.price < 0) throw invalid("The price must be above zero.");
  const booked = seatsBooked(trip.id);
  if (visibility.seats < booked) throw invalid(`${booked} seats are already booked.`);
}

const STATUS: Record<TripStatus, string> = { draft: "Draft", published: "Published", archived: "Archived" };
const readFile = (file: File) => URL.createObjectURL(file);

export const tripsMock: AdminApi["trips"] = {
  list: (params, signal) =>
    respond(
      () =>
        listRows(db().trips.map(toRow), params, {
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
        }),
      { signal },
    ),
  options: (signal) =>
    respond(
      () => {
        const people = db().staff.filter((item) => item.status === "active").map(({ id, name }) => ({ id, name }));
        return {
          schools: db().schools.map(({ id, name, code }) => ({ id, name, code })),
          managers: people,
          reviewers: people,
          destinations: [...new Set(db().trips.map((trip) => trip.basics.destination))].toSorted(),
        };
      },
      { signal },
    ),
  create: (input) =>
    respond(
      () => {
        if (input.startDate < cairoDate()) throw invalid("This day has passed.");
        const trip = blankTrip(newId("trp"), AGENCY_TERMS, input);
        db().trips.push(trip);
        addAudit({ area: "trip", record: { id: trip.id, label: input.name }, action: "Trip added" });
        return { id: trip.id };
      },
      { write: true },
    ),
  get: (id, signal) => respond(() => toDetail(find(id)), { signal }),
  save: (id, section, { version, values }) =>
    respond(
      () => {
        const trip = find(id);
        checkVersion(trip, version);
        const next = { ...trip, [section]: { ...trip[section], ...values } } as TripRecord;
        if (section === "visibility") {
          const { visibility } = next;
          const school = visibility.audience === "school" ? db().schools.find((item) => item.id === visibility.school?.id) : undefined;
          visibility.school = school ? { id: school.id, name: school.name } : null;
          visibility.code = school ? visibility.code || school.code : null;
          visibility.privateLink = school ? (trip.visibility.privateLink ?? `https://tripit.example/t/${id.replace(/^trp-/, "")}?key=mock-${newId("key")}`) : null;
        }
        if (section === "pricing" && next.payments.deposit) next.payments = { ...next.payments, installments: followPrice(next.pricing.price, next.payments.installments) };
        validate(next);
        const price = (value: TripRecord) => value.pricing.price;
        addAudit({ area: "trip", record: { id, label: next.basics.name }, ...(price(trip) === price(next) ? { action: `${section[0].toUpperCase()}${section.slice(1)} changed` } : { action: "Price", before: formatEgp(price(trip)), after: formatEgp(price(next)) }) });
        Object.assign(trip, next);
        touch(trip);
        return toDetail(trip);
      },
      { write: true },
    ),
  setStatus: (id, { version, action }) =>
    respond(
      () => {
        const trip = find(id);
        checkVersion(trip, version);
        if (action === "publish" && missingIn(trip).length) throw invalid("Some sections are not finished yet.");
        const next: Record<typeof action, Trip["status"]> = { publish: "published", unpublish: "draft", archive: "archived", restore: "draft" };
        addAudit({ area: "trip", record: { id, label: trip.basics.name }, action: "Status", before: STATUS[trip.status], after: STATUS[next[action]] });
        trip.status = next[action];
        touch(trip);
        return toDetail(trip);
      },
      { write: true },
    ),
  uploadPhoto: (id, file) =>
    respond(
      () => {
        find(id);
        return { id: newId("photo"), url: readFile(file), alt: "" };
      },
      { write: true },
    ),
  uploadTerms: (id, { version, file }) =>
    respond(
      () => {
        const trip = find(id);
        checkVersion(trip, version);
        const last = Number(trip.documents.schoolTerms?.version ?? 0);
        trip.documents.schoolTerms = { version: String(last + 1), updatedAt: now(), fileName: file.name };
        touch(trip);
        return toDetail(trip);
      },
      { write: true },
    ),
  termsUrl: (id, kind) =>
    respond(() => {
      const terms = kind === "agency" ? find(id).documents.agencyTerms : find(id).documents.schoolTerms;
      if (!terms) throw invalid("There is no file yet.");
      return { url: URL.createObjectURL(new Blob([`Sample terms, version ${terms.version}. The real file opens here.`], { type: "text/plain" })) };
    }),
  pairs: (id, signal) =>
    respond(
      () => {
        const bookings = bookingsOf(id);
        const byId = new Map(bookings.map((booking) => [booking.id, booking]));
        const friendOf = (booking: (typeof bookings)[number]) => (booking.roomPick ? byId.get(booking.roomPick) : undefined);
        const isMatched = (booking: (typeof bookings)[number]) => friendOf(booking)?.roomPick === booking.id;
        return {
          matched: bookings.filter((booking) => isMatched(booking) && booking.id < booking.roomPick!).map((booking) => ({ id: booking.id, names: [booking.traveller.name, friendOf(booking)!.traveller.name] as [string, string] })),
          waiting: bookings.filter((booking) => friendOf(booking) && !isMatched(booking)).map((booking) => ({ id: booking.id, name: booking.traveller.name, friend: friendOf(booking)!.traveller.name })),
          none: bookings.filter((booking) => !friendOf(booking)).map((booking) => ({ id: booking.id, name: booking.traveller.name })),
        };
      },
      { signal },
    ),
};
