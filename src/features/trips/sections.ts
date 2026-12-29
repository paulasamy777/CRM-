import type { TripSection } from "@/lib/api/schemas/trip";

/** The steps of the editor, in the order of the designs. */
export const SECTIONS: { key: TripSection; label: string }[] = [
  { key: "basics", label: "Basics" },
  { key: "itinerary", label: "Itinerary" },
  { key: "pricing", label: "Price and extras" },
  { key: "payments", label: "Payments" },
  { key: "documents", label: "IDs and slip" },
  { key: "room", label: "Room with a friend" },
  { key: "visibility", label: "Who can book" },
];

export const sectionLabel = (key: TripSection) => SECTIONS.find((item) => item.key === key)!.label;

/** Text boxes that hold a list: one item per line. */
export const toLines = (text: string) => text.split("\n").map((line) => line.trim()).filter(Boolean);
