import { toQuery, type ListParams } from "./list";
import { bookingOptionsSchema, bookingPageSchema } from "./schemas/booking";
import { nothing } from "./schemas/common";
import { navCountsSchema, preferencesSchema, staffSessionSchema, type Preferences } from "./schemas/session";
import { searchSchema } from "./schemas/search";
import { request } from "./request";

/** The staff API (SRS 7.4). One entry per resource. The mock implements the same shape. */
export const httpApi = {
  session: {
    signIn: (input: { email: string; password: string }) => request("/auth/login", { method: "POST", body: input, schema: nothing }),
    signOut: () => request("/auth/sign-out", { method: "POST", schema: nothing }),
    me: (signal?: AbortSignal) => request("/me", { schema: staffSessionSchema, signal }),
    savePreferences: (input: Partial<Preferences>) =>
      request("/me/preferences", { method: "PATCH", body: input, schema: preferencesSchema }),
    navCounts: (signal?: AbortSignal) => request("/nav-counts", { schema: navCountsSchema, signal }),
  },
  bookings: {
    list: (params: ListParams, signal?: AbortSignal) => request(`/bookings${toQuery(params)}`, { schema: bookingPageSchema, signal }),
    options: (signal?: AbortSignal) => request("/bookings/options", { schema: bookingOptionsSchema, signal }),
  },
  search: (q: string, signal?: AbortSignal) => request(`/search?${new URLSearchParams({ q })}`, { schema: searchSchema, signal }),
};

export type AdminApi = typeof httpApi;
