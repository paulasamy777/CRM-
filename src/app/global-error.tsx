"use client";

import { ErrorState } from "@/components/feedback";
import "./globals.css";

/** Only when the layout itself fails, for example when the session cannot be loaded. */
export default function GlobalError({ error, reset }: { error: Error; reset: () => void }) {
  return (
    <html lang="en">
      <body>
        <title>Something went wrong · TripIt</title>
        <main>
          <ErrorState error={error} onRetry={reset} />
        </main>
      </body>
    </html>
  );
}
