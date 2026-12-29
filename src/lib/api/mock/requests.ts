import { blankTrip } from "../../blankTrip";
import { formatDate } from "../../dates";
import { formatEgp } from "../../money";
import type { AdminApi } from "../http";
import type { QuoteInput, RequestDetail, RequestRow, RequestStage } from "../schemas/request";
import { addHistory, checkVersion, db, newId, type RequestRecord } from "./db";
import { day, minutesFromNow, now } from "./db/clock";
import { defaultInstallments } from "./db/requests";
import { AGENCY_TERMS } from "./db/trips";
import { invalid, listRows, mustFind, respond } from "./runtime";
import { currentMockStaff } from "./session";

const STAGE_NAMES: Record<RequestStage, string> = { new: "New", contacted: "Contacted", quoted: "Quoted", won: "Won", lost: "Lost" };
/** Quoted and Won are never set by hand. Sending a quote and the school's answer do that. */
const allowedStages: Record<RequestStage, RequestStage[]> = { new: ["contacted", "lost"], contacted: ["lost"], quoted: ["lost"], won: [], lost: ["contacted"] };
const EXTRA_PRICES: Record<string, number> = { "Quad bikes": 65_000, "Stargazing guide": 30_000, "Boat ride": 45_000 };

const personOf = (id: string | null) => {
  const staff = db().staff.find((item) => item.id === id);
  return staff ? { id: staff.id, name: staff.name } : null;
};

function toRow(record: RequestRecord): RequestRow {
  const { id, schoolName, contact, destination, month, days, students, source, receivedAt, replyDueAt, stage, lostReason, quote } = record;
  return {
    id,
    schoolName,
    contactName: contact.name,
    destination,
    month,
    days,
    students,
    source,
    receivedAt,
    replyDueAt: stage === "new" ? replyDueAt : null,
    stage,
    lostReason,
    owner: personOf(record.ownerId),
    quote: quote && { status: quote.status, total: quote.pricePerStudent * quote.students },
  };
}

function suggest(record: RequestRecord): QuoteInput {
  const { estimate, budget, students, teachers, days } = record;
  const range = estimate ?? budget ?? { min: 1_000_000, max: 1_200_000 };
  const price = Math.round((range.min + range.max) / 2 / 50_000) * 50_000;
  return {
    pricePerStudent: price,
    students,
    freeTeacherSeats: teachers,
    validUntil: day(14),
    installments: defaultInstallments(price),
    extras: Object.entries(EXTRA_PRICES).map(([name, value], i) => ({ id: `extra-${i + 1}`, name, price: value, offered: record.extras.includes(name) })),
    days: Array.from({ length: days }, (_, i) => ({
      id: `day-${i + 1}`,
      title: i === 0 ? `Drive to ${record.destination}` : i === days - 1 ? "Last morning and the drive home" : "A full day out",
      stops: i === 0 ? [record.pickup, "Lunch"] : ["Morning activity", "Lunch"],
      meals: ["lunch"],
      overnight: i === days - 1 ? null : `${record.destination} hotel`,
    })),
  };
}

const toDetail = (record: RequestRecord): RequestDetail => ({
  ...toRow(record),
  version: record.version,
  contact: record.contact,
  teachers: record.teachers,
  grades: record.grades,
  budget: record.budget,
  extras: record.extras,
  pickup: record.pickup,
  notes: record.notes,
  estimate: record.estimate,
  quote: record.quote,
  suggestion: suggest(record),
  allowedStages: allowedStages[record.stage],
  history: record.history.toReversed(),
});

const find = (id: string) => mustFind(db().requests, id, "this request");

function change(id: string, version: number, work: (record: RequestRecord) => void) {
  return respond(
    () => {
      const record = find(id);
      checkVersion(record, version);
      work(record);
      return toDetail(record);
    },
    { write: true },
  );
}

function storeQuote(record: RequestRecord, input: QuoteInput) {
  if (record.stage === "won" || record.stage === "lost") throw invalid("This request is closed.");
  if (input.installments.reduce((sum, item) => sum + item.amount, 0) !== input.pricePerStudent) throw invalid("The installments do not add up to the price.");
  const before = record.quote;
  // The school keeps the version it has seen. A change after that starts a new one.
  const isNew = !before || before.status !== "draft";
  record.quote = {
    ...input,
    id: before?.id ?? newId("quo"),
    version: isNew ? (before?.version ?? 0) + 1 : before.version,
    status: "draft",
    sentAt: null,
    link: null,
    schoolNote: before?.schoolNote ?? null,
    tripId: null,
  };
}

export const requestsMock: AdminApi["requests"] = {
  list: (params, signal) =>
    respond(
      () =>
        listRows(db().requests.map(toRow), params, {
          search: (row) => [row.schoolName, row.contactName, row.destination, db().requests.find((item) => item.id === row.id)?.contact.phone],
          filters: {
            source: (row, value) => row.source === value,
            owner: (row, value) => (row.owner?.id ?? "none") === value,
            destination: (row, value) => row.destination === value,
          },
          views: Object.fromEntries(Object.keys(STAGE_NAMES).map((stage) => [stage, (row: RequestRow) => row.stage === stage])),
          sorts: {
            // The closest deadline first, then the one that has waited longest.
            reply: (row) => `${row.replyDueAt ?? "9"} ${row.receivedAt}`,
            received: (row) => row.receivedAt,
            school: (row) => row.schoolName,
            owner: (row) => row.owner?.name,
            students: (row) => row.students,
          },
          defaultSort: "reply",
          date: (row) => row.receivedAt,
        }),
      { signal },
    ),
  options: (signal) =>
    respond(
      () => ({
        owners: db().staff.filter((staff) => staff.status === "active" && staff.roleId !== "role-manager").map(({ id, name }) => ({ id, name })),
        destinations: [...new Set([...db().requests.map((item) => item.destination), ...db().trips.map((trip) => trip.basics.destination)])].toSorted(),
        schools: db().schools.map(({ id, name }) => ({ id, name })),
      }),
      { signal },
    ),
  next: () =>
    respond(() => ({ id: db().requests.filter((item) => item.stage === "new").toSorted((a, b) => (a.replyDueAt ?? "9").localeCompare(b.replyDueAt ?? "9"))[0]?.id ?? null })),
  get: (id, signal) => respond(() => toDetail(find(id)), { signal }),
  create: (input) =>
    respond(
      () => {
        const id = newId("req");
        const by = currentMockStaff().user.name;
        db().requests.push({
          ...input,
          id,
          version: 1,
          schoolId: db().schools.find((school) => school.name === input.schoolName)?.id ?? null,
          extras: [],
          pickup: "School gate",
          estimate: null,
          stage: "new",
          lostReason: null,
          receivedAt: now(),
          replyDueAt: minutesFromNow(240),
          quote: null,
          history: [{ id: newId("his"), at: now(), by, action: "Added by hand", before: null, after: null, reason: null }],
        });
        return { id };
      },
      { write: true },
    ),
  setStage: (id, { version, stage, reason }) =>
    change(id, version, (record) => {
      if (!allowedStages[record.stage].includes(stage)) throw invalid("The request cannot move to this stage.");
      if (stage === "lost" && !reason) throw invalid("Write a reason.");
      addHistory(record, { action: "Stage", before: STAGE_NAMES[record.stage], after: STAGE_NAMES[stage], reason });
      record.stage = stage;
      record.lostReason = stage === "lost" ? (reason ?? null) : null;
    }),
  assign: (id, { version, ownerId }) =>
    change(id, version, (record) => {
      addHistory(record, { action: "Owner", before: personOf(record.ownerId)?.name ?? "Nobody", after: personOf(ownerId)?.name ?? "Nobody" });
      record.ownerId = ownerId;
    }),
  saveQuote: (id, { version, quote }) =>
    change(id, version, (record) => {
      storeQuote(record, quote);
      record.version += 1;
    }),
  sendQuote: (id, { version, quote }) =>
    change(id, version, (record) => {
      storeQuote(record, quote);
      const stored = record.quote!;
      Object.assign(stored, { status: "sent", sentAt: now(), schoolNote: null, link: `https://tripit.example/quotes/${stored.id}?key=mock-v${stored.version}` });
      addHistory(record, { action: `Quote version ${stored.version} sent`, after: `${formatEgp(stored.pricePerStudent)} for ${stored.students} students, valid until ${formatDate(stored.validUntil)}` });
      record.stage = "quoted";
    }),
  convert: (id, input) =>
    respond(
      () => {
        const record = find(id);
        const { quote } = record;
        if (input.startDate > input.endDate) throw invalid("The trip ends before it starts.");
        if (quote?.status !== "approved") throw invalid("Only an approved quote can become a trip.");
        const tripId = newId("trp");
        const trip = blankTrip(tripId, AGENCY_TERMS, { ...input, destination: record.destination });
        trip.pricing = {
          ...trip.pricing,
          price: quote.pricePerStudent,
          freeTeacherSeats: quote.freeTeacherSeats,
          addons: quote.extras.filter((extra) => extra.offered).map((extra) => ({ id: newId("add"), name: extra.name, price: extra.price, limit: null, enabled: true })),
        };
        trip.itinerary.days = trip.itinerary.days.map((empty, i) => (quote.days[i] ? { ...quote.days[i], id: empty.id } : empty));
        trip.payments.deposit = quote.installments.length > 1;
        trip.payments.installments = quote.installments.map((item) => ({ ...item, id: newId("plan"), kind: "amount", value: item.amount }));
        trip.visibility = { ...trip.visibility, audience: "school", school: record.schoolId ? { id: record.schoolId, name: record.schoolName } : null, seats: quote.students, bookingClosesAt: null, showSpotsLeft: false };
        db().trips.push(trip);
        quote.status = "converted";
        quote.tripId = tripId;
        addHistory(record, { action: "Turned into a draft trip", after: input.name });
        record.stage = "won";
        return { tripId };
      },
      { write: true },
    ),
};
