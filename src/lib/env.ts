/**
 * Mock data is on by default in development and tests. A production build uses it only when
 * NEXT_PUBLIC_USE_MOCK=true is set on purpose, so sample data never appears by accident.
 */
const flag = process.env.NEXT_PUBLIC_USE_MOCK;

export const USE_MOCK = flag ? flag === "true" : process.env.NODE_ENV !== "production";
