import "server-only";
import { and, desc, eq, or, type SQL } from "drizzle-orm";
import type { SiteContent } from "@/lib/api/schemas/content";
import type { Photo, Terms } from "@/lib/api/schemas/trip";
import { addDays, cairoDate } from "@/lib/dates";
import { planAmounts } from "@/lib/plan";
import { getContent } from "./content";
import { db } from "./db";
import { notFound } from "./errors";
import { absoluteUrl, filesById, privateUrl } from "./files";
import { takeOff } from "./quote";
import { clearTries, countTry } from "./rate-limit";
import { schools, trips, tripUpdates } from "./schema";
import { ApiError } from "@/lib/api/errors";
import { agencyTerms, loadTrips, type LoadedTrip } from "./trips";

/** "Closing soon" starts this many days before booking closes (WEB-36). */
const CLOSING_SOON_DAYS = 7;

const image = (photo: Photo | undefined, alt: string) => ({ src: photo ? absoluteUrl(photo.url) : null, alt: photo?.alt || alt });
export const slugOf = (name: string) => name.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-");

export type BookingState = "open" | "closing_soon" | "closed" | "sold_out";

export function bookingState({ seatsBooked, visibility, basics }: LoadedTrip): BookingState {
  const closes = visibility.bookingClosesAt ? Date.parse(visibility.bookingClosesAt) : 0;
  if (closes <= Date.now() || basics.startDate <= cairoDate()) return "closed";
  if (seatsBooked >= visibility.seats) return "sold_out";
  return closes - Date.now() < CLOSING_SOON_DAYS * 86_400_000 ? "closing_soon" : "open";
}

/**
 * What each payment comes to for someone who books today. Installments whose day has passed are paid
 * with the first one, so nobody is late the moment they book.
 */
export function planToday({ pricing, payments }: Pick<LoadedTrip, "pricing" | "payments">, price = pricing.price) {
  const today = cairoDate();
  const amounts = planAmounts(pricing.price, payments.installments);
  const rows = payments.installments.map((item, index) => ({ label: item.label, amount: amounts[index], dueDate: item.dueDate ?? today }));
  const [first, ...later] = rows;
  const passed = later.filter((row) => row.dueDate <= today);
  const plan = [{ ...first, dueDate: today, amount: first.amount + passed.reduce((sum, row) => sum + row.amount, 0) }, ...later.filter((row) => row.dueDate > today)];
  // The deposit stays what the page says.
  return takeOff(plan, pricing.price - price).filter((row, index) => index === 0 || row.amount > 0);
}

/** The shape of `TripSummary` in the website repository. */
export function toSummary(trip: LoadedTrip) {
  const { basics, visibility, seatsBooked, pricing } = trip;
  const left = Math.max(0, visibility.seats - seatsBooked);
  return {
    id: trip.id,
    slug: trip.slug,
    name: basics.name,
    destination: { id: slugOf(basics.destination), name: basics.destination, image: image(basics.photos[0], basics.destination) },
    coverImage: image(basics.photos[0], basics.name),
    startDate: basics.startDate,
    endDate: basics.endDate,
    visibility: visibility.audience,
    school: visibility.audience === "school" ? visibility.school : null,
    bookingState: bookingState(trip),
    price: pricing.price,
    priceUnit: visibility.audience === "school" ? "per_student" : "per_person",
    bookingDeadline: visibility.bookingClosesAt!,
    seats: { soldOut: left === 0, showSpotsLeft: visibility.showSpotsLeft, left: visibility.showSpotsLeft ? left : null },
  };
}

const published = (where?: SQL) => and(eq(trips.status, "published"), where);
const cleanCode = (code: string) => code.trim().toUpperCase().replace(/\s/g, "");

/** Everyone sees the public trips. A code adds the trips of that school (WEB-25). */
export async function listPublicTrips(code: string | null) {
  const open = eq(trips.isSchoolOnly, false);
  const list = await loadTrips(db(), published(code ? or(open, eq(trips.code, cleanCode(code))) : open));
  return list.filter((trip) => trip.basics.endDate >= cairoDate()).map(toSummary);
}

const termsLink = (slug: string, kind: "agency" | "school", terms: Terms | null) => terms && { version: terms.version, url: absoluteUrl(`/api/v1/trips/${slug}/terms/${kind}`) };

/** A family reads them before it signs, so there is no sign-in. The file itself stays behind a short link. */
export async function publicTerms(slug: string, kind: string): Promise<Response> {
  const [trip] = await loadTrips(db(), published(eq(trips.slug, slug)));
  const stored = kind === "agency" ? await agencyTerms(db()) : kind === "school" ? trip?.row.documents.schoolTerms : null;
  const file = trip && stored && (await filesById(db(), [stored.fileId])).get(stored.fileId);
  if (!file) throw notFound("these terms");
  return new Response(null, { status: 302, headers: { Location: absoluteUrl(privateUrl(file)), "Cache-Control": "no-store" } });
}

/** The shape of `Trip` in the website repository. No card fee and nothing about other families. */
export async function getPublicTrip(slug: string) {
  const [trip] = await loadTrips(db(), published(eq(trips.slug, slug)));
  if (!trip) throw notFound("this trip");
  const { pricing, payments, itinerary, documents, room } = trip;
  const updates = await db().select().from(tripUpdates).where(and(eq(tripUpdates.tripId, trip.id), eq(tripUpdates.isPublic, true))).orderBy(desc(tripUpdates.postedAt));
  const plan = payments.deposit ? planToday(trip) : [];
  return {
    ...toSummary(trip),
    status: trip.status,
    summary: trip.basics.description,
    paymentOptions: { payInFull: payments.payInFull, deposit: payments.deposit && plan.length > 1 },
    plans: plan.length > 1 ? [{ id: `plan-${trip.id}`, name: plan.length === 2 ? "Deposit and 1 installment" : `Deposit and ${plan.length - 1} installments`, deposit: plan[0].amount, installments: plan.slice(1) }] : [],
    lateFee: payments.lateFee,
    cancellationTiers: pricing.refundTiers.toSorted((a, b) => b.minDays - a.minDays).map(({ minDays, percent }) => ({ minDaysBeforeDeparture: minDays, refundPercent: percent })),
    discounts: { payInFull: payments.payInFull ? payments.payInFullDiscount : null, sibling: payments.siblingDiscount && { ...payments.siblingDiscount, stacksWithPayInFull: payments.siblingStacks } },
    addons: pricing.addons.filter((addon) => addon.enabled).map(({ id, name, price }) => ({ id, name, price })),
    itinerary: itinerary.days.map((day, index) => ({ day: index + 1, title: day.title, description: day.stops.join(", "), meals: day.meals, overnight: day.overnight })),
    transportAndStay: itinerary.transportAndStay,
    included: itinerary.included,
    notIncluded: itinerary.notIncluded,
    importantInfo: itinerary.importantInfo,
    updates: updates.map(({ id, postedAt, title, body }) => ({ id, postedAt: postedAt.toISOString(), title, body })),
    requireGuardian: documents.requireGuardian,
    /** The PDFs behind the permission slip. The addresses always open the newest version. */
    terms: { agency: termsLink(slug, "agency", documents.agencyTerms), school: termsLink(slug, "school", documents.schoolTerms) },
    documents: { required: documents.required, deadline: documents.deadline },
    roomWithFriend: { enabled: room.enabled, opensAt: room.opensAt, closesAt: room.closesAt, peerLimit: room.peerLimit, closedByAdmin: room.closedByStaff },
  };
}

/** A school code → the school, and its next trip (WEB-22). Wrong codes are counted, so nobody can try them all. */
export async function resolveCode(input: string, ip: string) {
  const key = `school-code:${ip}`;
  await countTry(key, 300);
  const code = cleanCode(input);
  const list = code ? await loadTrips(db(), published(and(eq(trips.isSchoolOnly, true), eq(trips.code, code)))) : [];
  const upcoming = list.filter((trip) => trip.basics.endDate >= cairoDate());
  const trip = upcoming.find((item) => ["open", "closing_soon"].includes(bookingState(item))) ?? upcoming[0];
  if (!trip?.visibility.school) {
    const [school] = await db().select({ id: schools.id }).from(schools).where(eq(schools.code, code));
    throw new ApiError(404, "invalid_code", school ? "Your school has no trips open right now." : "That school code didn't work. Check it and try again.", { code: "Check this code." });
  }
  await clearTries([key]);
  return { slug: trip.slug, schoolId: trip.visibility.school.id, schoolName: trip.visibility.school.name };
}

/** GET /site: everything on the website that staff edit under Content. */
export async function getSite() {
  const { contact, stats, partners, gallery, films, faq }: SiteContent = await getContent();
  const list = await loadTrips(db(), published(eq(trips.isSchoolOnly, false)));
  const recent = list.filter((trip) => trip.basics.endDate >= addDays(cairoDate(), -365));
  const destinations = new Map(recent.map((trip) => [slugOf(trip.basics.destination), toSummary(trip).destination]));
  const described = (photos: Photo[]) => photos.filter((photo) => photo.alt).map((photo) => image(photo, ""));
  return {
    contactLine: contact.line,
    online: contact.online,
    whatsappUrl: contact.whatsapp && `https://wa.me/${contact.whatsapp.replace(/\D/g, "")}`,
    email: contact.email,
    phone: contact.phone,
    social: { instagram: contact.instagram, tiktok: contact.tiktok },
    homeStats: stats.map(({ label, value }) => ({ label, value })),
    partnerSchools: partners,
    destinations: [...destinations.values()].toSorted((a, b) => a.name.localeCompare(b.name)),
    gallery: described(gallery),
    films: films.map((film) => ({ ...film, thumbnail: image(film.thumbnail, film.title) })),
    faq,
    // The certificates come later (OP-03). Until then the website hides the buttons (WEB-61).
    wallet: { apple: false, google: false },
  };
}
