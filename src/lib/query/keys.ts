import type { ListParams } from "../api/list";

/**
 * Every query key, from general to specific, so one call can refresh a whole area.
 * Build keys only here.
 */
export const queryKeys = {
  session: ["session"] as const,
  preferences: ["preferences"] as const,
  savedViews: (table: string) => ["saved-views", table] as const,
  search: (q: string) => ["search", q] as const,
  overview: {
    all: ["overview"] as const,
    tasks: (scope: string) => ["overview", "tasks", scope] as const,
    figures: (dates: object) => ["overview", "figures", dates] as const,
  },
  reminder: (input: object) => ["reminder", input] as const,
  requests: {
    all: ["requests"] as const,
    list: (params: ListParams) => ["requests", "list", params] as const,
    options: ["requests", "options"] as const,
    detail: (id: string) => ["requests", "detail", id] as const,
  },
  bookings: {
    all: ["bookings"] as const,
    lists: ["bookings", "list"] as const,
    list: (params: ListParams) => ["bookings", "list", params] as const,
    options: ["bookings", "options"] as const,
    detail: (id: string) => ["bookings", "detail", id] as const,
  },
  documents: {
    all: ["documents"] as const,
    list: (params: ListParams) => ["documents", "list", params] as const,
    detail: (id: string) => ["documents", "detail", id] as const,
    queue: ["documents", "queue"] as const,
  },
  trips: {
    all: ["trips"] as const,
    list: (params: ListParams) => ["trips", "list", params] as const,
    options: ["trips", "options"] as const,
    detail: (id: string) => ["trips", "detail", id] as const,
    pairs: (id: string) => ["trips", "pairs", id] as const,
  },
  field: {
    trips: ["field", "trips"] as const,
    roster: (tripId: string) => ["field", "roster", tripId] as const,
    arrivals: (tripId: string) => ["field", "arrivals", tripId] as const,
    album: (tripId: string) => ["field", "album", tripId] as const,
  },
  board: (kind: string, tripId: string) => ["board", kind, tripId] as const,
  settings: {
    main: ["settings"] as const,
    terms: ["settings-terms"] as const,
    templates: ["settings-templates"] as const,
    estimates: ["settings-estimates"] as const,
  },
  reports: (kind: string, dates: Pick<ListParams, "from" | "to">) => ["reports", kind, dates] as const,
  team: ["team"] as const,
  roles: ["roles"] as const,
  audit: {
    list: (params: ListParams) => ["audit", params] as const,
    people: ["audit-people"] as const,
  },
  content: ["content"] as const,
  directory: {
    all: ["directory"] as const,
    schools: (params: ListParams) => ["directory", "schools", params] as const,
    school: (id: string) => ["directory", "school", id] as const,
    families: (params: ListParams) => ["directory", "families", params] as const,
    family: (id: string) => ["directory", "family", id] as const,
  },
  payments: {
    all: ["payments"] as const,
    list: (params: ListParams) => ["payments", "list", params] as const,
    counts: ["payments", "counts"] as const,
    receipts: (params: ListParams) => ["payments", "receipts", params] as const,
    issues: (params: ListParams) => ["payments", "issues", params] as const,
    cancellations: (params: ListParams) => ["payments", "cancellations", params] as const,
    cancellation: (id: string) => ["payments", "cancellation", id] as const,
  },
  navCounts: ["nav-counts"] as const,
};
