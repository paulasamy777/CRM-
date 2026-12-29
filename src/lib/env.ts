/**
 * Where the app gets its data:
 *   true     in-repo mock data. The default in development and tests, so no database is needed.
 *   false    the real API. The default in a production build, so sample data never appears by accident.
 */
const flag = process.env.NEXT_PUBLIC_USE_MOCK;

export const USE_MOCK = flag ? flag === "true" : process.env.NODE_ENV !== "production";
