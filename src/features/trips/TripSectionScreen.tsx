"use client";

import type { ComponentType } from "react";
import type { TripSection } from "@/lib/api/schemas/trip";
import { BasicsSection } from "./sections/BasicsSection";
import { DocumentsSection } from "./sections/DocumentsSection";
import { ItinerarySection } from "./sections/ItinerarySection";
import { PaymentsSection } from "./sections/PaymentsSection";
import { PricingSection } from "./sections/PricingSection";
import { RoomSection } from "./sections/RoomSection";
import { VisibilitySection } from "./sections/VisibilitySection";

const SCREENS: Record<TripSection, ComponentType> = {
  basics: BasicsSection,
  itinerary: ItinerarySection,
  pricing: PricingSection,
  payments: PaymentsSection,
  documents: DocumentsSection,
  room: RoomSection,
  visibility: VisibilitySection,
};

export function TripSectionScreen({ section }: { section: TripSection }) {
  const Screen = SCREENS[section];
  return <Screen />;
}
