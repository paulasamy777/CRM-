import { routes } from "../routes";

/** Header that carries the asked-for path from proxy.ts to the server components. */
export const PATH_HEADER = "x-tripit-path";

/**
 * Where to go after signing in. Only a path on this site is accepted, so a crafted link
 * can never send someone to another site (design 5.1).
 */
export function safeNext(next: string | string[] | null | undefined): string {
  if (typeof next !== "string" || !next.startsWith("/")) return routes.today;
  const base = "https://tripit.invalid";
  // The URL parser reads "//x", "/\x" and tabs the way a browser does.
  if (!URL.canParse(next, base)) return routes.today;
  const url = new URL(next, base);
  if (url.origin !== base || url.pathname.startsWith("//")) return routes.today;
  if (url.pathname === "/" || url.pathname === routes.signIn || url.pathname.startsWith("/api/")) return routes.today;
  return url.pathname + url.search;
}

export const signInHref = (from: string | null | undefined) => {
  const next = safeNext(from);
  return next === routes.today ? routes.signIn : `${routes.signIn}?next=${encodeURIComponent(next)}`;
};

/** A full page load, so nothing private from the last session stays in memory. */
export const loadPage = (href: string) => window.location.assign(href);
