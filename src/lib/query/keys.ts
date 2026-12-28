/**
 * Every query key, from general to specific, so one call can refresh a whole area.
 * Build keys only here.
 */
export const queryKeys = {
  session: ["session"] as const,
  navCounts: ["nav-counts"] as const,
};
