import type { Terms, Trip } from "./api/schemas/trip";
import { daysBetween } from "./dates";

/** A new draft with nothing filled in but the basics. */
export function blankTrip(id: string, agencyTerms: Terms | null, basics: Pick<Trip["basics"], "name" | "destination" | "startDate" | "endDate">): Omit<Trip, "seatsBooked"> {
  const count = daysBetween(basics.startDate, basics.endDate) + 1;
  return {
    id,
    version: 1,
    status: "draft",
    updatedAt: new Date().toISOString(),
    basics: { ...basics, departureTime: null, description: "", photos: [], manager: null },
    itinerary: {
      days: Array.from({ length: count }, (_, i) => ({ id: `${id}-day-${i + 1}`, title: "", stops: [], meals: [], overnight: null })),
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
      agencyTerms,
      schoolTerms: null,
      requireGuardian: false,
    },
    room: { enabled: false, opensAt: null, closesAt: null, peerLimit: 1, closedByStaff: false },
    visibility: { audience: "public", school: null, code: null, privateLink: null, seats: 0, bookingClosesAt: null, showSpotsLeft: true },
  };
}
