/**
 * Where the app gets its data:
 *   true     in-repo mock data. The default in development and tests.
 *   mixed    the finished areas use the real API and the rest is still mock data. For trying a
 *            finished part before the whole backend is done. Never for real work.
 *   false    the real API everywhere. The default in a production build, so sample data never
 *            appears by accident.
 */
const flag = process.env.NEXT_PUBLIC_USE_MOCK;

export const USE_MOCK = flag ? flag === "true" : process.env.NODE_ENV !== "production";
export const IS_MIXED = flag === "mixed";
