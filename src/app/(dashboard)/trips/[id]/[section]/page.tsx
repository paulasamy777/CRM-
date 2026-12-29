import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { sectionLabel } from "@/features/trips/sections";
import { TripSectionScreen } from "@/features/trips/TripSectionScreen";
import { tripSectionSchema } from "@/lib/api/schemas/trip";
import { requirePermission } from "@/lib/auth/guard";

type Props = { params: Promise<{ id: string; section: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const section = tripSectionSchema.safeParse((await params).section);
  return { title: section.success ? `Trip: ${sectionLabel(section.data)}` : "Trip" };
}

export default async function TripSectionPage({ params }: Props) {
  // A layout does not run again when the section changes, so the page checks too.
  await requirePermission("trips.view");
  const section = tripSectionSchema.safeParse((await params).section);
  if (!section.success) notFound();
  return <TripSectionScreen section={section.data} />;
}
