"use client";

import { ErrorState } from "@/components/feedback";

/** Keeps the navigation when one page breaks. The details stay in the server log, never on screen (UX-03). */
export default function PageError({ error, reset }: { error: Error; reset: () => void }) {
  return <ErrorState error={error} onRetry={reset} />;
}
