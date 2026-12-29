import type { LateFeeRule, Meal, TripDay } from "../../schemas/trip";
import { daysBetween } from "../../../dates";
import { at, day, now } from "./clock";
import type { SchoolRecord, TripRecord } from "./types";

const EGP = 100;

export const schools: SchoolRecord[] = [
  {
    id: "sch-riverside",
    name: "Riverside International School",
    code: "RIVERSIDE27",
    coordinators: [
      { name: "Rania Fouad", email: "rania@riverside.example", phone: "+201000000101" },
      { name: "Hossam Zaki", email: "hossam@riverside.example", phone: "+201000000102" },
    ],
  },
  { id: "sch-nile", name: "Nile Valley School", code: "NILE27", coordinators: [{ name: "Ahmed Gamal", email: "ahmed@nilevalley.example", phone: "+201000000103" }] },
  { id: "sch-futures", name: "Futures Language School", code: "FUTURES27", coordinators: [{ name: "Sara Wael", email: "sara@futures.example", phone: "+201000000104" }] },
  { id: "sch-sunrise", name: "Sunrise International School", code: "SUNRISE27", coordinators: [{ name: "Youssef Nader", email: "youssef@sunrise.example", phone: "+201000000105" }] },
  { id: "sch-oasis", name: "Oasis Language School", code: "OASIS27", coordinators: [{ name: "Heba Lotfy", email: "heba@oasis.example", phone: "+201000000106" }] },
];

const karim = { id: "usr-karim", name: "Karim Fouad" };
const salma = { id: "usr-salma", name: "Salma Nabil" };

const dayRow = (id: string, title: string, stops: string[], meals: Meal[], overnight: string | null): TripDay => ({ id, title, stops, meals, overnight });

const growing: LateFeeRule = { kind: "growing", initial: 150 * EGP, amount: 50 * EGP, per: "day", graceDays: 0, cap: 500 * EGP };

interface Seed {
  slug: string;
  name: string;
  destination: string;
  start: number;
  nights: number;
  status?: TripRecord["status"];
  schoolId?: string;
  price: number;
  /** Pounds per installment. The first is paid at booking. */
  plan: number[];
  /** Days from today for every installment after the first. */
  due: number[];
  seats: number;
  description: string;
  photo: string;
  alt: string;
  manager?: TripRecord["basics"]["manager"];
  lateFee?: LateFeeRule;
  ids?: boolean;
  guardian?: boolean;
  rooms?: boolean;
  addons?: [string, number, number | null][];
  days?: TripDay[];
  closed?: boolean;
}

function buildTrip(seed: Seed, index: number): TripRecord {
  const school = schools.find((item) => item.id === seed.schoolId) ?? null;
  const id = `trp-${seed.slug}`;
  const days =
    seed.days ??
    Array.from({ length: seed.nights + 1 }, (_, i) =>
      dayRow(
        `${id}-day-${i + 1}`,
        i === 0 ? `Drive to ${seed.destination}` : i === seed.nights ? "Last morning and the drive home" : "A full day out",
        i === 0 ? ["School gate", "Welcome lunch", "Beach time"] : ["Morning activity", "Lunch", "Free time"],
        seed.nights === 0 ? ["lunch"] : i === seed.nights ? ["breakfast", "lunch"] : ["breakfast", "lunch", "dinner"],
        i === seed.nights ? null : `${seed.destination} hotel`,
      ),
    );
  return {
    id,
    version: 1,
    status: seed.status ?? "published",
    updatedAt: at(-2 - index, "15:20"),
    basics: {
      name: seed.name,
      destination: seed.destination,
      startDate: day(seed.start),
      endDate: day(seed.start + seed.nights),
      description: seed.description,
      photos: [
        { id: `${id}-photo-1`, url: `/images/mock/${seed.photo}.webp`, alt: seed.alt },
        { id: `${id}-photo-2`, url: "/images/mock/gallery-1.webp", alt: "A group of students on a balcony above the sea" },
      ],
      manager: seed.manager === undefined ? salma : seed.manager,
    },
    itinerary: {
      days,
      transportAndStay: ["Air-conditioned coach from the school gate", "Hotel rooms of 3 to 4 students"],
      included: ["Transport", "Accommodation", "All meals listed in the itinerary", "Activities"],
      notIncluded: ["Personal spending", "Optional extras"],
      importantInfo: ["Bring your National ID or passport.", "Be at the meeting point 30 minutes early."],
    },
    pricing: {
      price: seed.price * EGP,
      freeTeacherSeats: school ? 6 : 0,
      addons: (seed.addons ?? []).map(([name, price, limit], i) => ({ id: `${id}-addon-${i + 1}`, name, price: price * EGP, limit, enabled: true })),
      refundTiers: [
        { minDays: 61, percent: 90 },
        { minDays: 30, percent: 50 },
        { minDays: 14, percent: 25 },
        { minDays: 0, percent: 0 },
      ],
    },
    payments: {
      payInFull: true,
      deposit: seed.plan.length > 1,
      installments: seed.plan.map((amount, i) => ({
        id: `${id}-plan-${i + 1}`,
        label: i === 0 ? "Deposit" : `Installment ${i + 1}`,
        dueDate: i === 0 ? null : day(seed.due[i - 1]),
        kind: "amount",
        value: amount * EGP,
      })),
      lateFee: seed.lateFee ?? { kind: "none" },
      payInFullDiscount: { kind: "percent", value: 5 },
      discountOnEarlyPayoff: false,
      siblingDiscount: { kind: "fixed", value: 500 * EGP },
      siblingStacks: false,
      methods: { card: true, instapay: true, cash: true },
    },
    documents: {
      required: seed.ids ?? false,
      deadline: seed.ids ? at(seed.start - 14, "23:59") : null,
      reviewer: seed.ids ? karim : null,
      agencyTerms: { version: "3", updatedAt: at(-120, "10:00"), fileName: "tripit-terms-v3.pdf" },
      schoolTerms: school ? { version: "1", updatedAt: at(-100, "10:00"), fileName: "school-terms-v1.pdf" } : null,
      requireGuardian: seed.guardian ?? false,
    },
    room: {
      enabled: seed.rooms ?? false,
      opensAt: seed.rooms ? at(-20, "10:00") : null,
      closesAt: seed.rooms ? at(seed.start - 11, "23:59") : null,
      peerLimit: 1,
      closedByStaff: false,
    },
    visibility: {
      audience: school ? "school" : "public",
      school: school ? { id: school.id, name: school.name } : null,
      code: school?.code ?? null,
      privateLink: school ? `https://tripit.example/t/${seed.slug}?key=mock-${index + 1}` : null,
      seats: seed.seats,
      bookingClosesAt: at(seed.closed ? -3 : seed.start - 20, "23:59"),
      showSpotsLeft: !school,
    },
  };
}

const seeds: Seed[] = [
  {
    slug: "fayoum-autumn-camp",
    name: "Fayoum Autumn Camp",
    destination: "Fayoum",
    start: -45,
    nights: 1,
    status: "archived",
    schoolId: "sch-futures",
    price: 6_800,
    plan: [3_000, 3_800],
    due: [-70],
    seats: 32,
    description: "One night by the lake with a sunset walk on the dunes.",
    photo: "fayoum",
    alt: "Dunes near the Fayoum lake",
  },
  {
    slug: "fayoum-desert-escape",
    name: "Fayoum Desert Escape",
    destination: "Fayoum",
    start: 74,
    nights: 2,
    schoolId: "sch-riverside",
    price: 14_500,
    plan: [5_000, 4_750, 4_750],
    due: [-3, 28],
    seats: 70,
    description: "Three days of dunes, Wadi El Rayan waterfalls and a night camp under the stars.",
    photo: "fayoum-desert-escape",
    alt: "Aerial view of the Fayoum lake and dunes",
    lateFee: growing,
    ids: true,
    guardian: true,
    rooms: true,
    addons: [
      ["Quad bikes", 650, 40],
      ["Stargazing guide", 300, null],
    ],
    days: [
      dayRow("fay-day-1", "Drive to Fayoum", ["School gate", "Lunch at the lake", "Pottery village", "Sandboarding", "Sunset walk"], ["lunch", "dinner"], "Lake Camp, Wadi El Rayan"),
      dayRow("fay-day-2", "Waterfalls and the desert", ["Wadi El Rayan waterfalls", "Whale Valley", "Night camp"], ["breakfast", "lunch", "dinner"], "Lake Camp, Wadi El Rayan"),
      dayRow("fay-day-3", "Kayaks and the drive home", ["Magic Lake", "Lunch", "School gate"], ["breakfast", "lunch"], null),
    ],
  },
  {
    slug: "sokhna-sea-days",
    name: "Sokhna Sea Days",
    destination: "Ain Sokhna",
    start: 52,
    nights: 2,
    price: 11_900,
    plan: [4_000, 3_950, 3_950],
    due: [9, 24],
    seats: 60,
    description: "Water sports, beach games and a boat afternoon in Ain Sokhna.",
    photo: "sokhna-sea-days",
    alt: "The beach at Ain Sokhna",
    ids: true,
    addons: [["Jet ski session", 900, 25]],
  },
  {
    slug: "ras-sudr-seniors",
    name: "Ras Sudr Seniors",
    destination: "Ras Sudr",
    start: 33,
    nights: 3,
    price: 17_200,
    plan: [6_000, 5_600, 5_600],
    due: [-6, 12],
    seats: 50,
    description: "Four days of kite surfing, 4x4 runs and beach evenings for the senior year.",
    photo: "ras-sudr-seniors",
    alt: "Students on the beach at Ras Sudr",
    lateFee: { kind: "fixed", amount: 250 * EGP, graceDays: 3 },
    ids: true,
    manager: karim,
  },
  {
    slug: "galala-weekend",
    name: "Galala Weekend",
    destination: "Galala",
    start: 19,
    nights: 1,
    schoolId: "sch-nile",
    price: 8_400,
    plan: [4_200, 4_200],
    due: [-12],
    seats: 45,
    description: "A mountain weekend with a cable car ride and a sea view hike.",
    photo: "galala-weekend",
    alt: "Galala mountain above the sea",
    closed: true,
  },
  {
    slug: "sokhna-yacht-weekend",
    name: "Sokhna Yacht Weekend",
    destination: "Ain Sokhna",
    start: 11,
    nights: 1,
    price: 9_800,
    plan: [9_800],
    due: [],
    seats: 30,
    description: "Two days on the water with snorkelling and a deck lunch.",
    photo: "sokhna-yacht-weekend",
    alt: "A yacht off Ain Sokhna",
  },
  {
    slug: "galala-lookout",
    name: "Galala Lookout Day",
    destination: "Galala",
    start: 40,
    nights: 0,
    price: 2_350,
    plan: [2_350],
    due: [],
    seats: 45,
    description: "A day trip to the lookout with lunch and the cable car.",
    photo: "galala-lookout",
    alt: "The lookout over the Red Sea",
  },
  {
    slug: "siwa-oasis-weekend",
    name: "Siwa Oasis Weekend",
    destination: "Siwa",
    start: 95,
    nights: 3,
    status: "draft",
    price: 18_500,
    plan: [8_500, 10_000],
    due: [60],
    seats: 40,
    description: "Salt lakes, the old town and a night in the desert.",
    photo: "fayoum",
    alt: "Desert dunes at sunset",
    manager: null,
    ids: true,
  },
];

export const seedTrips = (): TripRecord[] => seeds.map(buildTrip);

/** A new draft with nothing filled in but the basics. */
export function blankTrip(id: string, basics: Pick<TripRecord["basics"], "name" | "destination" | "startDate" | "endDate">): TripRecord {
  const count = daysBetween(basics.startDate, basics.endDate) + 1;
  return {
    id,
    version: 1,
    status: "draft",
    updatedAt: now(),
    basics: { ...basics, description: "", photos: [], manager: null },
    itinerary: {
      days: Array.from({ length: count }, (_, i) => dayRow(`${id}-day-${i + 1}`, "", [], [], null)),
      transportAndStay: [],
      included: [],
      notIncluded: [],
      importantInfo: [],
    },
    pricing: { price: 0, freeTeacherSeats: 0, addons: [], refundTiers: [] },
    payments: {
      payInFull: true,
      deposit: false,
      installments: [],
      lateFee: { kind: "none" },
      payInFullDiscount: null,
      discountOnEarlyPayoff: false,
      siblingDiscount: null,
      siblingStacks: false,
      methods: { card: true, instapay: true, cash: true },
    },
    documents: {
      required: false,
      deadline: null,
      reviewer: null,
      agencyTerms: { version: "3", updatedAt: at(-120, "10:00"), fileName: "tripit-terms-v3.pdf" },
      schoolTerms: null,
      requireGuardian: false,
    },
    room: { enabled: false, opensAt: null, closesAt: null, peerLimit: 1, closedByStaff: false },
    visibility: { audience: "public", school: null, code: null, privateLink: null, seats: 0, bookingClosesAt: null, showSpotsLeft: true },
  };
}
