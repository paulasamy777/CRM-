import type { Trip, TripMissing } from "./api/schemas/trip";
import { cairoDate, daysBetween } from "./dates";
import { planProblem } from "./plan";

type Checked = Omit<Trip, "seatsBooked"> & { seatsBooked?: number };

/** What a trip still needs before it can go on the site, by section (design 9.5). The server has the last word. */
export function missingIn(trip: Checked): TripMissing[] {
  const { basics, itinerary, pricing, payments, documents, room, visibility } = trip;
  const missing: TripMissing[] = [];
  const need = (section: TripMissing["section"], isMissing: boolean, message: string) => {
    if (isMissing) missing.push({ section, message });
  };
  const start = basics.startDate;

  need("basics", !basics.description, "Write a short description.");
  need("basics", basics.photos.length === 0, "Add a cover photo.");
  const length = daysBetween(start, basics.endDate) + 1;
  need("itinerary", itinerary.days.length !== length, `The dates cover ${length === 1 ? "1 day" : `${length} days`}, and the itinerary has ${itinerary.days.length}.`);
  need("itinerary", itinerary.days.some((day) => !day.title), "Give every day a title.");
  need("pricing", pricing.price <= 0, "Set the price per student.");
  need("pricing", !pricing.refundTiers.some((tier) => tier.minDays === 0), "Set the cancellation refunds.");
  need("payments", !payments.payInFull && !payments.deposit, "Turn on at least one way to pay.");
  need("payments", !Object.values(payments.methods).some(Boolean), "Turn on at least one payment method.");
  const problem = payments.deposit && pricing.price > 0 ? planProblem({ price: pricing.price, installments: payments.installments, startDate: start }) : null;
  need("payments", problem !== null, `Installments: ${problem}`);
  need("documents", documents.required && !documents.deadline, "Set the ID upload deadline.");
  need("documents", documents.required && documents.deadline !== null && cairoDate(new Date(documents.deadline)) >= start, "The ID deadline must come before departure.");
  need("room", room.enabled && (!room.opensAt || !room.closesAt), "Set when room picks open and close.");
  need("room", room.enabled && room.closesAt !== null && cairoDate(new Date(room.closesAt)) >= start, "Room picks must close before departure.");
  need("visibility", visibility.audience === "school" && !visibility.school, "Pick the school.");
  need("visibility", visibility.seats <= 0, "Set the number of seats.");
  need("visibility", !visibility.bookingClosesAt, "Set when booking closes.");
  need("visibility", visibility.bookingClosesAt !== null && cairoDate(new Date(visibility.bookingClosesAt)) > start, "Booking must close by the departure day.");
  return missing;
}
