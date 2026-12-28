"use client";

import { parseAsString, useQueryState } from "nuqs";
import type { ListParams } from "@/lib/api";
import { usePreferences } from "@/lib/auth/usePreferences";
import { cleanRange, rangeDays } from "@/lib/range";

/**
 * The one date filter behind every page (DSH-03). The URL comes first, so a shared link wins.
 * Without it, the last choice of this person applies, which is how it follows them between pages.
 */
export function useDateRange() {
  const [inUrl, setInUrl] = useQueryState("range", parseAsString.withOptions({ history: "push" }));
  const { preferences, save } = usePreferences();
  const range = cleanRange(inUrl ?? preferences.range);
  const days = rangeDays(range);
  const setRange = (next: string) => {
    save({ range: next || null });
    void setInUrl(next || null);
  };
  const params: Pick<ListParams, "from" | "to"> = days ?? {};
  return { range, days, params, setRange };
}
