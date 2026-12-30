import "server-only";
import { and, eq, inArray, or, sql, type SQL } from "drizzle-orm";
import { ApiError } from "@/lib/api/errors";
import { cairoDate, fromCairoInput } from "@/lib/dates";
import { formatEgp } from "@/lib/money";
import { addHistory, codeOf, expireHolds, isActive, loadBookings, lockSeats, oncePerTrip, signLink, unpaidOf, type LoadedBooking } from "./bookings";
import { db, type Executor, type Tx } from "./db";
import { invalid, notFound } from "./errors";
import { coordinatedSchools, familyName, type Family } from "./family-session";
import { offer, receiptPdf } from "./exports";
import { tripMoments } from "./field";
import { filesById, absoluteUrl, privateUrl } from "./files";
import { newId } from "./ids";
import { bookingState, planToday } from "./public-trips";
import { queueMessage } from "./messages";
import { messageFields } from "./payments";
import { discountFor, quote } from "./quote";
import { countTry } from "./rate-limit";
import { roomState } from "./rooms";
import { bookings, documents, files, installments, orders, trips } from "./schema";
import { newToken } from "./secrets";
import { getSettings } from "./settings";
import { agencyTerms, loadTrips, seatsChanged, type LoadedTrip } from "./trips";

/** People on the website read their number the way they write it. */
const localPhone = (phone: string) => phone.replace(/^\+20/, "0");
const sum = (amounts: number[]) => amounts.reduce((total, amount) => total + amount, 0);
const statusOf = (status: string) => (status === "upcoming" ? "due" : status) as "due" | "overdue" | "paid";

export interface TravellerInput {
  fullName: string;
  dateOfBirth: string;
  gender: "female" | "male";
  nationality: string;
  idType: "national_id" | "passport";
  idNumber: string;
  email: string;
  grade: string | null;
  health: { dietary: string; medical: string; specialRequests: string };
  emergencyContact: { name: string; mobile: string };
}
export interface BookingInput {
  tripSlug: string;
  schoolCode: string | null;
  travellers: TravellerInput[];
  addonIds: string[];
  paymentOption: "full" | "deposit";
}

/** A document as the website knows it. The links are only made for the family itself. */
export function toUpload({ row, trip, document }: LoadedBooking, byId: Map<string, typeof files.$inferSelect>) {
  const side = (id: string | null) => {
    const file = byId.get(id ?? "");
    return file ? { previewUrl: absoluteUrl(privateUrl(file)), fileName: file.name, mimeType: file.type, sizeBytes: file.size } : null;
  };
  return {
    id: document.id,
    bookingId: row.orderId,
    travellerId: row.id,
    type: document.status === "missing" ? null : document.type,
    status: document.status,
    deadline: trip.documents.deadline,
    front: side(document.frontId),
    back: side(document.backId),
    rejection: document.status === "rejected" ? document.rejection : null,
    submittedAt: document.submittedAt?.toISOString() ?? null,
  };
}

/**
 * The shape of `Booking` in the website repository. Travellers who still have to pay for the first time are
 * one booking with one payment. After that each traveller has a booking of their own.
 */
async function toBooking(tx: Executor, group: LoadedBooking[], all: LoadedBooking[], isOwn: boolean) {
  const [first] = group;
  const { row, trip } = first;
  const isOrder = row.status === "held";
  const sequences = [...new Set(group.flatMap((booking) => booking.installments.map((item) => item.sequence)))].toSorted((a, b) => a - b);
  const wanted = isOwn ? await filesById(tx, group.flatMap(({ document }) => [document.frontId, document.backId])) : new Map();
  const unpaid = group.flatMap(unpaidOf);
  const paid = sum(group.flatMap((booking) => booking.payments.map((payment) => payment.amount)));
  const totals = { total: sum(group.flatMap((booking) => booking.installments.map((item) => item.amount))), discount: sum(group.map((booking) => booking.row.discount)) };
  return {
    id: isOrder ? row.orderId : row.id,
    number: row.number,
    code: codeOf(row),
    tripId: trip.id,
    tripSlug: trip.slug,
    tripName: trip.name,
    startDate: trip.startDate,
    endDate: trip.endDate,
    departureAt: fromCairoInput(`${trip.startDate}T${trip.departureTime ?? "00:00"}`),
    /** false until staff write down when the group leaves. The website shows only the day then. */
    hasDepartureTime: trip.departureTime !== null,
    status: row.status,
    paymentOption: row.paymentOption,
    planId: row.paymentOption === "deposit" ? `plan-${trip.id}` : null,
    travellers: group.map(({ row: item, schoolName }) => ({
      id: item.id,
      fullName: item.travellerName,
      dateOfBirth: item.dateOfBirth,
      gender: item.gender,
      nationality: item.nationality,
      idType: item.idType,
      email: item.email,
      school: item.schoolId && schoolName ? { id: item.schoolId, name: schoolName } : null,
      grade: item.grade,
      // A coordinator sees who goes and what is missing, never the ID number or the health of a student.
      idNumber: isOwn ? item.idNumber : "",
      health: isOwn ? { dietary: item.health.dietary, medical: item.health.medical, specialRequests: item.health.requests } : { dietary: "", medical: "", specialRequests: "" },
      emergencyContact: isOwn ? { name: item.emergency.name, mobile: localPhone(item.emergency.phone) } : { name: "", mobile: "" },
    })),
    addons: row.addons,
    permission: {
      status: row.permission,
      signedByName: row.signedBy,
      signedAt: row.signedAt?.toISOString() ?? null,
      termsVersion: row.termsVersion,
      guardian: row.guardian && { name: row.guardian.name, whatsapp: isOwn ? localPhone(row.guardian.phone) : "", signedAt: row.permission === "signed" ? (row.guardianSignature?.at ?? row.signedAt?.toISOString() ?? null) : null },
      guardianShareUrl: isOwn && row.permission === "awaiting_guardian" && row.signToken ? `/sign/${row.signToken}` : null,
    },
    installments: sequences.map((sequence) => {
      const items = group.flatMap((booking) => booking.installments.filter((item) => item.sequence === sequence));
      return { id: items[0].id, sequence, label: items[0].label, amount: sum(items.map((item) => item.amount)), dueDate: items[0].dueDate, status: statusOf(items[0].status), lateFee: sum(items.map((item) => item.lateFee)), paidAt: items[0].paidAt?.toISOString() ?? null };
    }),
    totals: {
      ...totals,
      paid,
      outstanding: isActive(row) ? sum(unpaid.map((item) => item.amount + item.lateFee)) : 0,
      /** Everything that is left, if it is paid now. Less than `outstanding` when the trip gives something off for it. */
      payoff: isActive(row) ? sum(group.map((booking) => quote(booking, "balance").total)) : 0,
    },
    holdExpiresAt: isOrder ? (row.holdExpiresAt?.toISOString() ?? null) : null,
    documents: isActive(row) ? group.filter(({ document }) => document.status !== "not_required").map((booking) => toUpload(booking, wanted)) : [],
    room: isActive(row) && !isOrder ? await roomState(tx, first, isOwn) : null,
    boardingCode: `tripit:board:${codeOf(row)}`,
    /** The other travellers of the same checkout, each with a pass of their own (OFF-01). */
    siblings: isOrder ? [] : all.filter((other) => other.row.orderId === row.orderId && other.row.id !== row.id && other.row.status === "confirmed").map((other) => ({ code: codeOf(other.row), fullName: other.row.travellerName })),
    /** false for a coordinator, who can look but not pay, sign or change anything (WEB-76). */
    canManage: isOwn,
    createdAt: row.createdAt.toISOString(),
  };
}

/** Who may see what: their own bookings, and for a coordinator the ones of their school (WEB-76). */
async function visible(family: Family): Promise<SQL> {
  const theirs = await coordinatedSchools(family);
  return or(eq(bookings.familyId, family.id), theirs.length ? and(inArray(bookings.schoolId, theirs), inArray(bookings.status, ["held", "confirmed"])) : undefined)!;
}

const groupsOf = (list: LoadedBooking[]) => [...Map.groupBy(list, ({ row }) => (row.status === "held" ? row.orderId : row.id)).values()];

export async function myTrips(family: Family) {
  const list = await loadBookings(db(), await visible(family));
  const answer = [];
  for (const group of groupsOf(list)) answer.push(await toBooking(db(), group, list, group[0].row.familyId === family.id));
  return answer;
}

/**
 * The website asks with the id of a booking, with the id of a checkout, or with a code such as TP-10452.
 * `list` is what one payment is about: the booking, or everyone in a checkout that is not paid yet.
 */
async function findMine(tx: Executor, where: SQL, key: string): Promise<{ list: LoadedBooking[]; all: LoadedBooking[] }> {
  const number = /^TP-(\d{1,9})$/i.exec(key)?.[1];
  const [hit] = await tx.select({ orderId: bookings.orderId }).from(bookings).where(and(where, or(eq(bookings.id, key), eq(bookings.orderId, key), number ? eq(bookings.number, Number(number)) : undefined))).limit(1);
  if (!hit) throw notFound("this booking");
  const all = await loadBookings(tx, and(where, eq(bookings.orderId, hit.orderId)));
  const main = all.find(({ row }) => row.id === key || row.number === Number(number)) ?? all.find(({ row }) => isActive(row)) ?? all[0];
  return { list: main.row.status === "held" ? all.filter(({ row }) => row.status === "held") : [main], all };
}

export async function myBooking(family: Family, key: string) {
  const { list, all } = await findMine(db(), await visible(family), key);
  return toBooking(db(), list, all, list[0].row.familyId === family.id);
}

/** News and photos of the trip. Apart from the booking, because its links stop working after some minutes. */
export async function myMoments(family: Family, key: string) {
  const [booking] = (await findMine(db(), await visible(family), key)).list;
  return tripMoments(booking, booking.row.familyId === family.id);
}

/** The receipt of one traveller, for the family and for nobody else. */
export async function myReceipt(family: Family, key: string) {
  const [booking] = (await findMine(db(), eq(bookings.familyId, family.id), key)).list;
  const { url, fileName } = await offer(await receiptPdf(booking), `tripit-receipt-${codeOf(booking.row)}.pdf`, "application/pdf");
  return { url: absoluteUrl(url), fileName };
}

export async function setPhotoConsent(family: Family, key: string, consent: boolean) {
  await db().transaction(async (tx) => {
    const list = await lockMine(tx, family, key);
    await tx.update(bookings).set({ photoConsent: consent }).where(inArray(bookings.id, list.map(({ row }) => row.id)));
    for (const booking of list) if (booking.row.photoConsent !== consent) await addHistory(tx, familyName(family), booking, { action: "Photos for other families", before: booking.row.photoConsent ? "Shown" : "Blurred", after: consent ? "Shown" : "Blurred" });
  });
  return myMoments(family, key);
}

/** The bookings that one tap on Pay or Sign is about. The checkout is locked, so nothing changes in between. */
export async function lockMine(tx: Tx, family: Family, key: string): Promise<LoadedBooking[]> {
  const mine = eq(bookings.familyId, family.id);
  const [{ row }] = (await findMine(tx, mine, key)).list;
  await tx.select({ id: orders.id }).from(orders).where(eq(orders.id, row.orderId)).for("update");
  return (await findMine(tx, mine, key)).list;
}

async function addonsFor(tx: Tx, trip: LoadedTrip, ids: string[], travellers: number) {
  const chosen = [...new Set(ids)].map((id) => trip.pricing.addons.find((addon) => addon.id === id && addon.enabled));
  if (chosen.some((addon) => !addon)) throw invalid("One of the add-ons is not there any more. Choose again.", { addonIds: "Choose again." });
  for (const addon of chosen) {
    if (addon!.limit === null) continue;
    const [{ taken }] = await tx.select({ taken: sql<number>`count(*)::int` }).from(bookings).where(and(eq(bookings.tripId, trip.id), sql`${bookings.status} in ('held', 'confirmed') and ${bookings.addons} @> ${JSON.stringify([{ id: addon!.id }])}::jsonb`));
    if (taken + travellers > addon!.limit) throw invalid(`${addon!.name} is full.`, { addonIds: `${addon!.name} is full.` });
  }
  return chosen.map((addon) => ({ id: addon!.id, name: addon!.name, price: addon!.price }));
}

/** POST /bookings: checks everything again, takes the seats and holds them while the family pays (WEB-50..57). */
export async function createBooking(family: Family, input: BookingInput) {
  await countTry(`book:${family.id}`, 20);
  // Seats of holds that just ran out are free now, not at the next minute.
  await expireHolds();
  const { payments: settings } = await getSettings();
  const orderId = newId("ord");
  const duplicate = (index: number, message: string) => new ApiError(409, "duplicate_student", message, { [`travellers.${index}.idNumber`]: "Already booked on this trip." });
  await oncePerTrip(
    db().transaction(async (tx) => {
      const [{ id } = { id: "" }] = await tx.select({ id: trips.id }).from(trips).where(and(eq(trips.slug, input.tripSlug), eq(trips.status, "published")));
      if (!id) throw notFound("this trip");
      const free = await lockSeats(tx, id);
      const [trip] = await loadTrips(tx, eq(trips.id, id));
      const { pricing, payments, visibility, documents: papers } = trip;
      const isSchool = visibility.audience === "school";

      if (isSchool && input.schoolCode?.trim().toUpperCase().replace(/\s/g, "") !== visibility.code) throw invalid("Use the school link or code to book this trip.", { "travellers.0.school": "Use the school link or code to book this trip." });
      if (isSchool && input.travellers.some((traveller) => !traveller.grade)) throw invalid("Choose the grade.", Object.fromEntries(input.travellers.flatMap((traveller, index) => (traveller.grade ? [] : [[`travellers.${index}.grade`, "Choose the grade."]]))));

      const others = await tx.select({ idNumber: bookings.idNumber, familyId: bookings.familyId, status: bookings.status }).from(bookings).where(and(eq(bookings.tripId, id), sql`${bookings.status} in ('held', 'confirmed')`));
      input.travellers.forEach(({ idNumber, fullName }, index) => {
        if (input.travellers.findIndex((other) => other.idNumber === idNumber) !== index) throw duplicate(index, "The same ID number is there twice.");
        const booked = others.find((other) => other.idNumber.toUpperCase() === idNumber);
        if (booked) throw duplicate(index, booked.familyId === family.id && booked.status === "held" ? `${fullName} already has a seat that is waiting for payment. Open My trips to finish it.` : "This traveller is already booked on this trip. Don't pay again.");
      });

      const state = bookingState(trip);
      if (state === "closed") throw new ApiError(409, "booking_closed", "Booking for this trip is closed.");
      if (free < 1) throw new ApiError(409, "sold_out", "This trip is sold out.");
      if (free < input.travellers.length) throw new ApiError(409, "not_enough_seats", free === 1 ? "Only 1 seat is left." : `Only ${free} seats are left.`);

      const canSplit = payments.deposit && planToday(trip).length > 1;
      if (input.paymentOption === "deposit" ? !canSplit : !payments.payInFull && canSplit) throw invalid("Choose one of the payment options of this trip.", { paymentOption: "Choose again." });

      const addons = await addonsFor(tx, trip, input.addonIds, input.travellers.length);
      const today = cairoDate();
      const holdExpiresAt = new Date(Date.now() + settings.holdHours.card * 3_600_000);
      // A child that is already booked makes this one the second (WEB-34).
      const before = others.filter((other) => other.familyId === family.id).length;
      await tx.insert(orders).values({ id: orderId, familyId: family.id, tripId: id });

      for (const [index, traveller] of input.travellers.entries()) {
        const isFull = input.paymentOption === "full";
        const discount = discountFor(pricing.price, { payInFull: isFull ? payments.payInFullDiscount : null, sibling: before + index > 0 ? payments.siblingDiscount : null, stacks: payments.siblingStacks });
        const plan = isFull ? [{ label: "Full payment", amount: pricing.price - discount, dueDate: today }] : planToday(trip, pricing.price - discount);
        // Add-ons are paid with the first installment (DSH-82).
        plan[0].amount += sum(addons.map((addon) => addon.price));
        const bookingId = newId("bkg");
        const [row] = await tx
          .insert(bookings)
          .values({
            id: bookingId,
            orderId,
            tripId: id,
            familyId: family.id,
            status: "held",
            holdExpiresAt,
            travellerName: traveller.fullName,
            dateOfBirth: traveller.dateOfBirth,
            gender: traveller.gender,
            nationality: traveller.nationality,
            idType: traveller.idType,
            idNumber: traveller.idNumber,
            email: traveller.email,
            schoolId: isSchool ? (visibility.school?.id ?? null) : null,
            grade: isSchool ? traveller.grade : null,
            health: { dietary: traveller.health.dietary, medical: traveller.health.medical, requests: traveller.health.specialRequests },
            emergency: { name: traveller.emergencyContact.name, phone: traveller.emergencyContact.mobile },
            paymentOption: input.paymentOption,
            lateFee: payments.lateFee,
            refundTiers: pricing.refundTiers,
            payoffDiscount: payments.discountOnEarlyPayoff ? payments.payInFullDiscount : null,
            discount,
            addons,
            permission: "awaiting_booker",
          })
          .returning();
        await tx.insert(installments).values(plan.map((item, position) => ({ ...item, id: newId("ins"), bookingId, sequence: position + 1 })));
        await tx.insert(documents).values({ id: newId("doc"), bookingId, status: papers.required ? "missing" : "not_required", type: traveller.idType });
        await addHistory(tx, familyName(family), { row }, { action: "Booked on the website", after: formatEgp(sum(plan.map((item) => item.amount))) });
      }
      await seatsChanged(tx, id);
    }),
    () => duplicate(0, "This traveller is already booked on this trip. Don't pay again."),
  );
  return myBooking(family, orderId);
}

const holdIsOver = () => new ApiError(409, "hold_expired", "The time to finish this booking ran out. Start again to see if there is still a seat.");
export function assertOpen(list: LoadedBooking[]): void {
  const { status, holdExpiresAt } = list[0].row;
  if (status === "expired" || (status === "held" && holdExpiresAt && holdExpiresAt.getTime() <= Date.now())) throw holdIsOver();
  if (status === "cancelled") throw new ApiError(409, "cancelled", "This booking is cancelled.");
}

/** POST /bookings/:id/slip. Signing again is how a family corrects the number of the guardian (WEB-53, WEB-54). */
export async function signSlip(family: Family, key: string, { fullName, guardian }: { fullName: string; guardian: { name: string; whatsapp: string } | null }) {
  await db().transaction(async (tx) => {
    const list = await lockMine(tx, family, key);
    assertOpen(list);
    const { row, trip } = list[0];
    if (row.permission === "signed") return;
    const needsGuardian = trip.documents.requireGuardian;
    if (needsGuardian && !guardian) throw invalid("Check the highlighted fields and try again.", { "guardian.name": "Enter the guardian's full name.", "guardian.whatsapp": "Enter the guardian's WhatsApp number." });
    if (needsGuardian && guardian!.whatsapp === family.phone) throw invalid("Check the highlighted fields and try again.", { "guardian.whatsapp": "Use a different number from your account's." });
    const agency = await agencyTerms(tx);
    const school = trip.documents.schoolTerms;
    const termsVersion = [`${agency?.version ?? 1}`, school && `school ${school.version}`].filter(Boolean).join(", ");
    // A new link each time, so an old one that went to a wrong number stops working.
    const signToken = needsGuardian ? newToken() : null;
    for (const booking of list) {
      await tx
        .update(bookings)
        .set({ permission: needsGuardian ? "awaiting_guardian" : "signed", signedBy: fullName, signedAt: new Date(), termsVersion, guardian: needsGuardian ? { name: guardian!.name, phone: guardian!.whatsapp } : null, signToken })
        .where(eq(bookings.id, booking.row.id));
      if (signToken && booking === list[0]) await queueMessage(tx, { templateId: "tpl-guardian-link", to: guardian!.whatsapp, bookingId: booking.row.id, fields: { ...messageFields(booking), traveller_name: list.map((item) => item.row.travellerName).join(", "), booker_name: familyName(family), guardian_name: guardian!.name, link: signLink(signToken) } });
      await addHistory(tx, familyName(family), booking, { action: "Permission slip", after: `Signed by ${fullName}, terms ${termsVersion}` }, ...(needsGuardian ? [{ action: "Guardian", after: guardian!.name }] : []));
    }
  });
  return myBooking(family, key);
}

/** GET /bookings/:id/review: what there is to pay, worked out again from what is stored (WEB-55). */
export async function reviewBooking(family: Family, key: string) {
  const { list } = await findMine(db(), eq(bookings.familyId, family.id), key);
  const { row, trip } = list[0];
  const people = list.length;
  const times = people > 1 ? ` × ${people}` : "";
  const discount = sum(list.map((booking) => booking.row.discount));
  const total = sum(list.flatMap((booking) => booking.installments.map((item) => item.amount)));
  const addons = sum(row.addons.map((addon) => addon.price)) * people;
  return {
    bookingId: key,
    dueNow: sum(list.map((booking) => quote(booking, row.paymentOption === "full" ? "balance" : "next").total)),
    total,
    discount,
    lines: [
      { label: `Trip, ${trip.isSchoolOnly ? "per student" : "per person"}${times}`, amount: total + discount - addons },
      ...row.addons.map((addon) => ({ label: `${addon.name} (add-on)${times}`, amount: addon.price * people })),
    ],
  };
}
