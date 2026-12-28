import type { Quote, RequestSource, RequestStage } from "../../schemas/request";
import { at, day, minutesFromNow } from "./clock";
import type { HistoryRecord } from "./types";

const EGP = 100;

export interface RequestRecord {
  id: string;
  version: number;
  source: RequestSource;
  schoolName: string;
  schoolId: string | null;
  contact: { name: string; role: string; email: string; phone: string };
  destination: string;
  /** First day of the month they asked for. */
  month: string;
  days: number;
  students: number;
  teachers: number;
  grades: string;
  budget: { min: number; max: number } | null;
  extras: string[];
  pickup: string;
  notes: string;
  /** The range the form showed them. */
  estimate: { min: number; max: number } | null;
  stage: RequestStage;
  lostReason: string | null;
  ownerId: string | null;
  receivedAt: string;
  replyDueAt: string | null;
  quote: Quote | null;
  history: HistoryRecord[];
}

const monthFrom = (offset: number) => `${day(offset).slice(0, 7)}-01`;

/** Splits a price in three, with the rounding on the last one so it always adds up. */
export function defaultInstallments(price: number): Quote["installments"] {
  const part = Math.floor(price / 3 / (50 * EGP)) * 50 * EGP;
  return [
    { label: "Deposit", dueDate: null, amount: part },
    { label: "Installment 2", dueDate: day(30), amount: part },
    { label: "Installment 3", dueDate: day(60), amount: price - part * 2 },
  ];
}

const quote = (id: string, price: number, students: number, changes: Partial<Quote>): Quote => ({
  id,
  version: 1,
  status: "sent",
  pricePerStudent: price * EGP,
  students,
  freeTeacherSeats: Math.ceil(students / 10),
  validUntil: day(12),
  installments: defaultInstallments(price * EGP),
  extras: [],
  days: [
    { id: `${id}-1`, title: "Drive out", stops: ["School gate", "Lunch", "Afternoon activity"], meals: ["lunch", "dinner"], overnight: "Hotel" },
    { id: `${id}-2`, title: "Full day and the drive home", stops: ["Morning activity", "Lunch", "School gate"], meals: ["breakfast", "lunch"], overnight: null },
  ],
  sentAt: at(-2, "14:10"),
  link: `https://tripit.example/quotes/${id}?key=mock`,
  schoolNote: null,
  tripId: null,
  ...changes,
});

type Seed = Pick<RequestRecord, "schoolName" | "destination" | "students" | "stage"> & Partial<RequestRecord> & { contactName: string; role?: string; monthOffset: number };

const seeds: Seed[] = [
  {
    schoolName: "Riverside International School",
    schoolId: "sch-riverside",
    contactName: "Rania Fouad",
    role: "Head of activities",
    destination: "Fayoum",
    monthOffset: 80,
    days: 3,
    students: 60,
    teachers: 6,
    grades: "Grades 10 to 11",
    budget: { min: 12_000 * EGP, max: 15_000 * EGP },
    estimate: { min: 13_200 * EGP, max: 14_900 * EGP },
    extras: ["Quad bikes", "Stargazing guide"],
    pickup: "School gate, New Cairo",
    stage: "new",
    ownerId: "usr-mariam",
    receivedAt: minutesFromNow(-18),
    replyDueAt: minutesFromNow(12),
  },
  { schoolName: "Nile Valley School", schoolId: "sch-nile", contactName: "Ahmed Gamal", destination: "Ain Sokhna", monthOffset: 110, students: 35, stage: "new", ownerId: "usr-mariam", receivedAt: minutesFromNow(-64), replyDueAt: minutesFromNow(150) },
  { schoolName: "Futures Language School", schoolId: "sch-futures", contactName: "Sara Wael", destination: "Galala", monthOffset: 48, days: 1, students: 90, stage: "new", ownerId: "usr-karim", source: "whatsapp", estimate: null, receivedAt: minutesFromNow(-190), replyDueAt: minutesFromNow(240) },
  { schoolName: "Sunrise International School", schoolId: "sch-sunrise", contactName: "Youssef Nader", destination: "Siwa", monthOffset: 80, days: 4, students: 24, stage: "new", ownerId: null, source: "phone", estimate: null, receivedAt: minutesFromNow(-310), replyDueAt: minutesFromNow(320) },
  { schoolName: "Green Delta College", contactName: "Mona Sabry", destination: "Ras Sudr", monthOffset: 95, students: 48, stage: "contacted", ownerId: "usr-karim", receivedAt: at(-3, "10:20") },
  { schoolName: "Horizon Private School", contactName: "Tamer Aziz", destination: "Ain Sokhna", monthOffset: 60, students: 32, stage: "contacted", ownerId: "usr-dina", source: "referral", estimate: null, receivedAt: at(-5, "12:40") },
  { schoolName: "Oasis Language School", schoolId: "sch-oasis", contactName: "Heba Lotfy", destination: "Ain Sokhna", monthOffset: 100, students: 40, stage: "contacted", ownerId: "usr-mariam", receivedAt: at(-4, "09:15"), quote: quote("quo-oasis", 9_900, 40, { status: "draft", sentAt: null, link: null }) },
  { schoolName: "Palm Hills Language School", contactName: "Nadia Emad", destination: "Fayoum", monthOffset: 90, students: 55, stage: "quoted", ownerId: "usr-mariam", receivedAt: at(-9, "11:05"), quote: quote("quo-palm", 13_900, 55, { status: "approved" }) },
  { schoolName: "Lotus School", contactName: "Wael Hosny", destination: "Galala", monthOffset: 70, days: 2, students: 44, stage: "quoted", ownerId: "usr-karim", receivedAt: at(-7, "15:30"), quote: quote("quo-lotus", 8_600, 44, { status: "changes_requested", schoolNote: "Can we leave on Thursday after school, and add a second lunch?" }) },
  { schoolName: "Capital Academy", contactName: "Laila Shawky", destination: "Ras Sudr", monthOffset: 85, days: 4, students: 38, stage: "quoted", ownerId: "usr-dina", source: "email", receivedAt: at(-6, "13:00"), quote: quote("quo-capital", 16_800, 38, {}) },
  { schoolName: "Riverside International School", schoolId: "sch-riverside", contactName: "Rania Fouad", destination: "Fayoum", monthOffset: 74, students: 64, stage: "won", ownerId: "usr-mariam", receivedAt: at(-95, "10:00"), quote: quote("quo-riverside", 14_500, 64, { status: "converted", tripId: "trp-fayoum-desert-escape", sentAt: at(-92, "12:00") }) },
  { schoolName: "Nile Valley School", schoolId: "sch-nile", contactName: "Ahmed Gamal", destination: "Galala", monthOffset: 19, days: 2, students: 45, stage: "won", ownerId: "usr-karim", source: "phone", receivedAt: at(-80, "16:45"), quote: quote("quo-nile", 8_400, 45, { status: "converted", tripId: "trp-galala-weekend", sentAt: at(-78, "12:00") }) },
  { schoolName: "Sunrise International School", schoolId: "sch-sunrise", contactName: "Youssef Nader", destination: "Siwa", monthOffset: 30, days: 4, students: 30, stage: "lost", lostReason: "The price was above their budget", ownerId: "usr-dina", receivedAt: at(-40, "09:30") },
  { schoolName: "Cedar School", contactName: "Omar Refaat", destination: "Ain Sokhna", monthOffset: 25, students: 28, stage: "lost", lostReason: "They moved the trip to next year", ownerId: "usr-karim", receivedAt: at(-33, "14:20") },
];

export const seedRequests = (): RequestRecord[] =>
  seeds.map(({ contactName, role = "Activities coordinator", monthOffset, ...seed }, index) => {
    const id = `req-${index + 1}`;
    const first = contactName.split(" ")[0].toLowerCase();
    const receivedAt = seed.receivedAt ?? at(-1);
    const source = seed.source ?? "website";
    return {
      id,
      version: 1,
      source,
      schoolId: null,
      contact: { name: contactName, role, email: `${first}@school${index + 1}.example`, phone: `+2010000002${String(index).padStart(2, "0")}` },
      month: monthFrom(monthOffset),
      days: 3,
      teachers: Math.ceil(seed.students / 10),
      grades: "Grades 9 to 12",
      budget: null,
      extras: [],
      pickup: "School gate",
      notes: "",
      estimate: { min: 9_500 * EGP, max: 12_500 * EGP },
      lostReason: null,
      ownerId: null,
      receivedAt,
      replyDueAt: null,
      quote: null,
      history: [{ id: `${id}-his-1`, at: receivedAt, by: source === "website" ? contactName : "Karim Fouad", action: source === "website" ? "Sent the Plan a Trip form" : "Added by hand", before: null, after: null, reason: null }],
      ...seed,
    };
  });
