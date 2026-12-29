import { addDays } from "../../../dates";
import type { DocumentStatus } from "../../schemas/booking";
import type { LateFeeRule } from "../../schemas/trip";
import { at, day, minutesFromNow } from "./clock";
import { createRandom, type Random } from "./random";
import type { BookingRecord, FamilyRecord, PaymentRecord, TripRecord } from "./types";

const GIRLS = ["Farida", "Hana", "Jana", "Laila", "Malak", "Nour", "Salma", "Mariam", "Yasmin", "Habiba", "Talia", "Lina", "Dina", "Rana", "Maya"];
const BOYS = ["Ali", "Omar", "Youssef", "Ziad", "Adam", "Karim", "Marwan", "Hamza", "Seif", "Yassin", "Tarek", "Khaled", "Ibrahim", "Fares", "Anas"];
const FATHERS = ["Hassan", "Tarek", "Sherif", "Osama", "Amr", "Mostafa", "Hazem", "Walid", "Nabil", "Ashraf", "Magdy", "Essam", "Medhat", "Ramy", "Hesham"];
const FAMILY = ["Mansour", "Saleh", "Lotfy", "Reda", "Fathy", "Kamel", "Samir", "Zaki", "Farouk", "Shawky", "Anwar", "Barakat", "Selim", "Rashad", "Helmy"];

interface Person {
  first: string;
  father: string;
  family: string;
  gender: "female" | "male";
  grade?: string;
}

/** What a booking looks like. Anything left out gets an ordinary value. */
interface Shape {
  person?: Person;
  /** Installments already paid. */
  paid?: number;
  status?: BookingRecord["status"];
  permission?: BookingRecord["permission"]["status"];
  document?: DocumentStatus;
  submittedMinutesAgo?: number;
  resubmitted?: boolean;
  /** Index, within the same trip, of the booking they want to share with. null means no pick yet. */
  pick?: number | null;
  dietary?: string;
  medical?: string;
  holdMinutes?: number;
  passport?: boolean;
}

const named = (first: string, father: string, family: string, gender: Person["gender"], grade: string): Person => ({ first, father, family, gender, grade });

/** The ten students in the approved Bookings design come first. */
const fayoum: Shape[] = [
  { person: named("Ali", "Hamdy", "Nasser", "male", "Grade 10"), paid: 2, document: "submitted", submittedMinutesAgo: 14, pick: null },
  { person: named("Laila", "Osama", "Reda", "female", "Grade 10"), paid: 3, document: "approved", pick: 11 },
  { person: named("Farida", "Ali", "Mansour", "female", "Grade 11"), paid: 1, document: "rejected", pick: 4, medical: "Asthma, carries an inhaler" },
  { person: named("Hana", "Tarek", "Saleh", "female", "Grade 10"), paid: 1, document: "missing", pick: null },
  { person: named("Jana", "Sherif", "Lotfy", "female", "Grade 11"), paid: 1, document: "approved", pick: 2, dietary: "Vegetarian" },
  { person: named("Malak", "Hassan", "Mahmoud", "female", "Grade 11"), paid: 2, document: "approved", pick: 6 },
  { person: named("Nour", "Adel", "Ibrahim", "female", "Grade 11"), paid: 2, document: "approved", pick: 5 },
  { person: named("Omar", "Khaled", "Samir", "male", "Grade 11"), paid: 1, document: "submitted", submittedMinutesAgo: 40, passport: true, pick: 8 },
  { person: named("Youssef", "Amr", "Fathy", "male", "Grade 11"), paid: 3, document: "approved", pick: 7 },
  { person: named("Ziad", "Mostafa", "Kamel", "male", "Grade 10"), paid: 2, document: "missing", pick: 0 },
  { person: named("Yasmin", "Wael", "Farouk", "female", "Grade 10"), paid: 2, document: "submitted", submittedMinutesAgo: 125, resubmitted: true, pick: null },
  { person: named("Salma", "Wael", "Shawky", "female", "Grade 10"), paid: 3, document: "approved", pick: 1 },
];

/** Every other booking on the trip, so the counts match the design: 6 without an ID and 7 without a room pick. */
function fayoumRest(): Shape[] {
  return Array.from({ length: 52 }, (_, i): Shape => {
    const index = fayoum.length + i;
    if (i < 2) return { paid: 0, status: "held", permission: "awaiting_guardian", holdMinutes: 60 * (5 + i * 9), document: "missing", pick: null };
    if (i < 4) return { paid: 2, document: "missing", pick: null };
    return { paid: i % 5 === 0 ? 3 : 2, document: "approved", pick: index % 2 === 0 ? index + 1 : index - 1 };
  });
}

const many = (count: number, shape: (index: number) => Shape): Shape[] => Array.from({ length: count }, (_, i) => shape(i));

const shapes: Record<string, Shape[]> = {
  "trp-fayoum-autumn-camp": many(29, () => ({ paid: 2 })),
  "trp-fayoum-desert-escape": [...fayoum, ...fayoumRest()],
  "trp-sokhna-sea-days": many(41, (i) => {
    if (i < 2) return { paid: 1, document: "submitted", submittedMinutesAgo: 190 + i * 1200 };
    if (i === 2) return { paid: 0, status: "held", document: "missing", holdMinutes: 35 };
    if (i === 3) return { paid: 0, status: "expired", document: "missing" };
    if (i < 6) return { paid: 1, status: "cancelled", document: "approved" };
    return { paid: i % 4 === 0 ? 3 : 1, document: i % 9 === 0 ? "missing" : "approved", dietary: i % 11 === 0 ? "No nuts" : undefined };
  }),
  "trp-ras-sudr-seniors": many(46, (i) => {
    if (i === 0) return { paid: 2, document: "submitted", submittedMinutesAgo: 1500, passport: true };
    if (i === 1) return { paid: 1, status: "cancelled", document: "approved" };
    return { paid: i % 6 === 0 ? 3 : 2, document: i % 13 === 0 ? "rejected" : "approved" };
  }),
  "trp-galala-weekend": many(43, (i) => (i < 2 ? { paid: 0, status: "expired" } : { paid: 2 })),
  "trp-sokhna-yacht-weekend": many(32, (i) => (i < 2 ? { paid: 0, status: "expired" } : { paid: 1 })),
  "trp-galala-lookout": many(21, (i) => (i === 0 ? { paid: 0, status: "held", holdMinutes: 60 * 20 } : { paid: 1 })),
};

const phone = (n: number) => `+2010${String(20_000_000 + n * 7_919).slice(0, 8)}`;

/** The rule from design 11.4: the first amount on the first late day, then more for each day after it. */
export function lateFeeFor(rule: LateFeeRule, installment: number, daysLate: number): number {
  if (rule.kind === "none") return 0;
  const late = daysLate - rule.graceDays;
  if (late <= 0) return 0;
  if (rule.kind === "fixed") return rule.amount;
  const raw =
    rule.kind === "percentage"
      ? Math.round((installment * rule.percent) / 100)
      : rule.initial + rule.amount * (rule.per === "day" ? late - 1 : Math.floor((late - 1) / 7));
  return rule.cap === null ? raw : Math.min(raw, rule.cap);
}

/** Paymob's fee sits on top of the face amount. Families never see it (PAY-01). */
export const cardFeeFor = (amount: number) => Math.round(amount * 0.0275) + 300;

function randomPerson(random: Random, grades: boolean): Person {
  const gender = random.chance(0.5) ? "female" : "male";
  return {
    first: random.pick(gender === "female" ? GIRLS : BOYS),
    father: random.pick(FATHERS),
    family: random.pick(FAMILY),
    gender,
    grade: grades ? `Grade ${random.int(10, 12)}` : undefined,
  };
}

export function seedBookings(trips: TripRecord[]) {
  const random = createRandom(27);
  const bookings: BookingRecord[] = [];
  const payments: PaymentRecord[] = [];
  const families: FamilyRecord[] = [];
  let number = 10_421;

  for (const trip of trips) {
    const list = shapes[trip.id] ?? [];
    const firstNumber = number;
    const departure = trip.basics.startDate;
    const isPast = departure < day(0);

    list.forEach((shape, index) => {
      const person = shape.person ?? randomPerson(random, trip.visibility.audience === "school");
      const paidCount = shape.paid ?? trip.payments.installments.length;
      const status = shape.status ?? "confirmed";
      const held = status === "held";
      const id = `bkg-${number}`;
      // Early enough for every installment already paid, and spread out so the charts have a shape.
      const age = isPast ? random.int(75, 100) : held ? 0 : trip.payments.installments.length > 1 && paidCount > 1 ? random.int(8, 62) : random.int(4, 48);
      const createdAt = held ? minutesFromNow(-random.int(60, 180)) : at(-age, `${String(random.int(9, 21)).padStart(2, "0")}:${String(random.int(0, 59)).padStart(2, "0")}`);
      const booker = `${person.father} ${person.family}`;

      // About one family in seven books a second child on another trip.
      const known = index % 7 === 6 && families.length > 20 && !shape.person ? families[random.int(0, families.length - 1)] : null;
      const family: FamilyRecord = known ?? {
        id: `fam-${number}`,
        name: booker,
        email: `${booker.toLowerCase().replace(" ", ".")}${number - 10_420}@example.com`,
        phone: phone(number - 10_420),
        createdAt,
      };
      if (!known) families.push(family);

      const installments: BookingRecord["installments"] = trip.payments.installments.map((row, i) => {
        const dueDate = row.dueDate ?? createdAt.slice(0, 10);
        const daysLate = Math.round((Date.parse(day(0)) - Date.parse(dueDate)) / 86_400_000);
        const paid = i < paidCount;
        const onTime = addDays(dueDate, -random.int(0, 4));
        const paidOn = i === 0 || onTime < createdAt.slice(0, 10) ? createdAt : `${onTime > day(-1) ? day(-random.int(1, 6)) : onTime}T16:${10 + (index % 45)}:00+02:00`;
        return {
          id: `${id}-ins-${i + 1}`,
          sequence: i + 1,
          label: row.label,
          amount: row.value,
          dueDate,
          lateFee: !paid && status === "confirmed" ? lateFeeFor(trip.payments.lateFee, row.value, daysLate) : 0,
          waived: null,
          paidAt: paid ? paidOn : null,
        };
      });
      for (const [i, installment] of installments.entries()) {
        if (!installment.paidAt) continue;
        const method = random.chance(0.78) ? "card" : random.chance(0.6) ? "instapay" : "cash";
        payments.push({
          id: `pay-${number}-${i + 1}`,
          bookingId: id,
          installmentId: installment.id,
          method,
          amount: installment.amount,
          cardFee: method === "card" ? cardFeeFor(installment.amount) : 0,
          receivedAt: installment.paidAt,
          recordedBy: method === "card" ? null : "Karim Fouad",
          note: null,
        });
      }

      const documentStatus = trip.documents.required ? (shape.document ?? "approved") : "not_required";
      const submittedAt = shape.submittedMinutesAgo ? minutesFromNow(-shape.submittedMinutesAgo) : at(-random.int(5, 20), "18:05");
      const signed = !shape.permission || shape.permission === "signed";
      const age17 = random.int(14, 18);
      bookings.push({
        id,
        number,
        version: 1,
        tripId: trip.id,
        familyId: family.id,
        status,
        createdAt,
        holdExpiresAt: held ? minutesFromNow(shape.holdMinutes ?? 600) : null,
        traveller: {
          name: `${person.first} ${person.father}`,
          dateOfBirth: `${Number(day(0).slice(0, 4)) - age17}-${String(random.int(1, 12)).padStart(2, "0")}-${String(random.int(1, 28)).padStart(2, "0")}`,
          gender: person.gender,
          nationality: random.chance(0.93) ? "Egyptian" : random.pick(["Jordanian", "British", "Sudanese"]),
          // Not a real format: these are samples.
          idNumber: shape.passport ? `A${random.int(1_000_000, 9_999_999)}` : `3${random.int(10_000_000_000, 99_999_999_999)}00`,
          email: `${person.first.toLowerCase()}.${number}@example.com`,
          schoolId: trip.visibility.school?.id ?? null,
          grade: person.grade ?? null,
        },
        health: { dietary: shape.dietary ?? "None", medical: shape.medical ?? "None", requests: index % 17 === 5 ? "Gets car sick, please seat near the front" : "" },
        emergency: { name: booker, phone: phone(number) },
        paymentOption: installments.length > 1 ? "deposit" : "full",
        discount: 0,
        addons: index % 5 === 0 ? trip.pricing.addons.slice(0, 1).map(({ id: addonId, name, price }) => ({ id: addonId, name, price })) : [],
        installments,
        permission: {
          status: shape.permission ?? "signed",
          signedBy: signed || shape.permission === "awaiting_guardian" ? booker : null,
          signedAt: signed || shape.permission === "awaiting_guardian" ? createdAt : null,
          termsVersion: trip.documents.agencyTerms?.version ?? null,
          guardian: trip.documents.requireGuardian ? { name: `${random.pick(GIRLS)} ${person.family}`, phone: phone(number + 3_000) } : null,
        },
        document: {
          id: `doc-${number}`,
          status: documentStatus,
          type: shape.passport ? "passport" : "national_id",
          submittedAt: documentStatus === "missing" || documentStatus === "not_required" ? null : submittedAt,
          resubmitted: shape.resubmitted ?? false,
          rejection: documentStatus === "rejected" ? { reason: "The back side is blurry. Please take the photo again in good light.", sides: ["back"] } : null,
          reviewedBy: documentStatus === "approved" || documentStatus === "rejected" ? "Karim Fouad" : null,
          reviewedAt: documentStatus === "approved" || documentStatus === "rejected" ? at(-random.int(1, 4), "11:30") : null,
        },
        roomPick: trip.room.enabled && typeof shape.pick === "number" ? `bkg-${firstNumber + shape.pick}` : null,
        notes: [],
        history: [
          { id: `${id}-his-1`, at: createdAt, by: booker, action: "Booked on the website", before: null, after: null, reason: null },
          ...(status === "confirmed" ? [{ id: `${id}-his-2`, at: createdAt, by: "TripIt", action: "Status", before: "Held", after: "Confirmed", reason: "First payment received" }] : []),
          ...(status === "expired" ? [{ id: `${id}-his-2`, at: at(-Math.max(age - 1, 0)), by: "TripIt", action: "Status", before: "Held", after: "Expired", reason: "The hold ran out" }] : []),
          ...(status === "cancelled" ? [{ id: `${id}-his-2`, at: at(-2, "13:15"), by: "Mariam Adel", action: "Status", before: "Confirmed", after: "Cancelled", reason: "Family asked to cancel" }] : []),
        ],
        messages: status === "expired" ? [] : [{ id: `${id}-msg-1`, at: createdAt, name: "Booking received", channel: "email", status: "sent" }],
      });
      number += 1;
    });
  }
  pairWithinGender(bookings);
  return { bookings, payments, families };
}

/** The generated pairs mix girls and boys, which the rooms screen would warn about everywhere. */
function pairWithinGender(bookings: BookingRecord[]) {
  const byId = new Map(bookings.map((booking) => [booking.id, booking]));
  const mixed = bookings.filter((booking) => {
    const friend = booking.roomPick ? byId.get(booking.roomPick) : undefined;
    return friend?.roomPick === booking.id && friend.traveller.gender !== booking.traveller.gender;
  });
  for (const gender of ["female", "male"] as const) {
    const pool = mixed.filter((booking) => booking.traveller.gender === gender);
    for (let i = 0; i + 1 < pool.length; i += 2) {
      pool[i].roomPick = pool[i + 1].id;
      pool[i + 1].roomPick = pool[i].id;
    }
  }
}
