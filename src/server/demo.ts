import "server-only";
import { sql } from "drizzle-orm";
import { codeOf, db as sample } from "@/lib/api/mock/db";
import type { Photo } from "@/lib/api/schemas/trip";
import type { Tx } from "./db";
import * as t from "./schema";
import { hashPassword, newToken } from "./secrets";

/**
 * Fills an empty database with the same made-up people, trips and bookings as the mock data (ENG-15).
 * It is the only file here that may read the mock. It runs only when DEMO_PASSWORD is set.
 */
export async function addDemoData(tx: Tx, password: string) {
  const data = structuredClone({ ...sample(), places: undefined });
  const { rooms, buses } = sample().places;
  const at = (moment: string) => new Date(moment);
  const passwordHash = await hashPassword(password);

  await tx.insert(t.staffUsers).values(data.staff.map((person) => ({ ...person, lastSeenAt: person.lastSeenAt ? at(person.lastSeenAt) : null, passwordHash: person.status === "invited" ? null : passwordHash })));

  // Pictures that come with the app. An upload gets the same kind of row.
  const pictures = new Map<string, typeof t.files.$inferInsert>();
  const picture = (id: string, url: string, isPublic = true) => {
    pictures.set(id, { id, isPublic, name: url.split("/").at(-1)!, type: url.endsWith(".svg") ? "image/svg+xml" : "image/webp", size: 0, staticUrl: url });
    return id;
  };
  const photo = ({ id, url, alt }: Photo) => ({ id: picture(id, url), alt });

  const { content, estimates } = data;
  await tx.insert(t.singletons).values([
    { key: "content", data: { ...content, version: undefined, gallery: content.gallery.map(photo), films: content.films.map((film) => ({ ...film, thumbnail: photo(film.thumbnail) })) } },
  ]).onConflictDoUpdate({ target: t.singletons.key, set: { data: sql`excluded.data` } });
  await tx.insert(t.estimateRules).values(estimates.rules);
  await tx.insert(t.schools).values(data.schools);

  await tx.insert(t.singletons).values({ key: "agency-terms", data: { ...data.trips[0].documents.agencyTerms, fileId: picture("terms-agency", "/images/mock/receipt.svg", false) } });
  const tripRows = data.trips.map(({ id, version, status, updatedAt, basics, itinerary, pricing, payments, documents, room, visibility }): typeof t.trips.$inferInsert => ({
    id,
    version,
    status,
    updatedAt: at(updatedAt),
    slug: id.replace(/^trp-/, ""),
    name: basics.name,
    destination: basics.destination,
    startDate: basics.startDate,
    endDate: basics.endDate,
    departureTime: basics.departureTime,
    description: basics.description,
    photos: basics.photos.map(photo),
    managerId: basics.manager?.id ?? null,
    itinerary,
    pricing,
    payments,
    documents: { required: documents.required, deadline: documents.deadline, requireGuardian: documents.requireGuardian, schoolTerms: documents.schoolTerms && { ...documents.schoolTerms, fileId: picture(`terms-${id}`, "/images/mock/receipt.svg", false) } },
    reviewerId: documents.reviewer?.id ?? null,
    room,
    schoolId: visibility.school?.id ?? null,
    isSchoolOnly: visibility.audience === "school",
    code: visibility.code,
    seats: visibility.seats,
    bookingClosesAt: visibility.bookingClosesAt ? at(visibility.bookingClosesAt) : null,
    showSpotsLeft: visibility.showSpotsLeft,
  }));
  const tripOf = new Map(data.trips.map((trip) => [trip.id, trip]));

  picture("demo-id-front", "/images/mock/id-front.webp", false);
  picture("demo-id-back", "/images/mock/id-back.webp", false);
  picture("demo-receipt", "/images/mock/receipt.svg", false);
  await tx.insert(t.files).values([...pictures.values()]);
  await tx.insert(t.trips).values(tripRows);

  await tx.insert(t.families).values(
    data.families.map(({ name, createdAt, ...family }) => {
      const [firstName, ...rest] = name.split(" ");
      return { ...family, firstName, lastName: rest.join(" "), createdAt: at(createdAt), emailConfirmed: true, passwordHash };
    }),
  );
  await tx.insert(t.orders).values(data.bookings.map(({ id, familyId, tripId, createdAt }) => ({ id: `ord-${id}`, familyId, tripId, createdAt: at(createdAt) })));
  await tx.insert(t.bookings).values(
    data.bookings.map(({ id, number, version, tripId, familyId, status, createdAt, holdExpiresAt, traveller, health, emergency, paymentOption, discount, addons, permission, document, roomPick }) => {
      const trip = tripOf.get(tripId)!;
      return {
        id, number, version, tripId, familyId, status, health, emergency, paymentOption, discount, addons, roomPick,
        orderId: `ord-${id}`,
        createdAt: at(createdAt),
        holdExpiresAt: holdExpiresAt ? at(holdExpiresAt) : null,
        travellerName: traveller.name,
        dateOfBirth: traveller.dateOfBirth,
        gender: traveller.gender,
        nationality: traveller.nationality,
        idType: document.type,
        idNumber: traveller.idNumber,
        email: traveller.email,
        schoolId: traveller.schoolId,
        grade: traveller.grade,
        lateFee: trip.payments.lateFee,
        refundTiers: trip.pricing.refundTiers,
        permission: permission.status,
        signedBy: permission.signedBy,
        signedAt: permission.signedAt ? at(permission.signedAt) : null,
        termsVersion: permission.termsVersion,
        guardian: permission.guardian,
        signToken: permission.guardian ? newToken() : null,
      };
    }),
  );
  await tx.execute(sql`select setval('booking_number', ${Math.max(...data.bookings.map((booking) => booking.number))})`);
  await tx.insert(t.installments).values(data.bookings.flatMap(({ id, installments }) => installments.map((item) => ({ ...item, bookingId: id, lateFee: item.paidAt ? item.lateFee : 0, paidAt: item.paidAt ? at(item.paidAt) : null }))));
  await tx.insert(t.payments).values(data.payments.map((payment) => ({ ...payment, receivedAt: at(payment.receivedAt) })));
  await tx.insert(t.documents).values(
    data.bookings.map(({ id, document }) => ({
      ...document,
      bookingId: id,
      submittedAt: document.submittedAt ? at(document.submittedAt) : null,
      reviewedAt: document.reviewedAt ? at(document.reviewedAt) : null,
      frontId: document.submittedAt ? "demo-id-front" : null,
      backId: document.submittedAt && document.type === "national_id" ? "demo-id-back" : null,
    })),
  );
  await tx.insert(t.messages).values(data.bookings.flatMap(({ id, messages, traveller }) => messages.map((message) => ({ ...message, at: at(message.at), bookingId: id, recipient: traveller.email, body: "" }))));
  await tx.insert(t.units).values(data.units);
  await tx.insert(t.places).values(([["rooms", rooms], ["buses", buses]] as const).flatMap(([kind, places]) => [...places].map(([bookingId, place]) => ({ bookingId, kind, ...place }))));
  await tx.insert(t.cancellations).values(data.cancellations.map(({ id, version, bookingId, requestedAt, familyNote, status, refund }) => ({ id, version, bookingId, requestedAt: at(requestedAt), familyNote, status, refund })));
  await tx.insert(t.receipts).values(data.receipts.map((receipt) => ({ ...receipt, submittedAt: at(receipt.submittedAt), fileId: "demo-receipt" })));
  await tx.insert(t.paymentIssues).values(data.issues.map((issue) => ({ ...issue, receivedAt: at(issue.receivedAt) })));
  await tx.insert(t.requests).values(
    data.requests.map(({ id, version, stage, source, schoolName, schoolId, ownerId, receivedAt, replyDueAt, lostReason, destination, month, days, students, teachers, contact, grades, budget, extras, pickup, notes, estimate, quote }) => ({
      id, version, stage, source, schoolName, schoolId, ownerId, lostReason, destination, month, days, students, teachers, quote,
      receivedAt: at(receivedAt),
      replyDueAt: replyDueAt ? at(replyDueAt) : null,
      details: { contact, grades, budget, extras, pickup, notes, estimate },
      quoteKey: quote?.sentAt ? newToken() : null,
    })),
  );
  await tx.insert(t.doneTasks).values(data.tasksDone.map((task) => ({ ...task, at: at(task.at) })));

  const lines = [
    ...data.audit,
    ...data.bookings.flatMap((booking) => booking.history.map((entry) => ({ ...entry, area: "booking" as const, record: { id: booking.id, label: `${codeOf(booking)}, ${booking.traveller.name}` } }))),
    ...data.requests.flatMap((request) => request.history.map((entry) => ({ ...entry, area: "request" as const, record: { id: request.id, label: request.schoolName } }))),
  ].toSorted((a, b) => Date.parse(a.at) - Date.parse(b.at));
  await tx.insert(t.auditLog).values(lines.map(({ at: moment, by, area, record, action, before, after, reason }) => ({ at: at(moment), by, area, recordId: record.id, recordLabel: record.label, action, before, after, reason })));
}
