import { NextResponse, type NextRequest } from "next/server";

/**
 * The browser only ever calls its own host. This forwards /api/admin/* to the staff API, so the
 * session cookie stays first-party (design 3.2). It runs per request, so API_ORIGIN can be set
 * when the server starts. It is not an authorization check: the API does that.
 */
export function proxy(request: NextRequest) {
  const origin = staffApiOrigin();
  if (!origin) return NextResponse.next();
  return NextResponse.rewrite(new URL(request.nextUrl.pathname + request.nextUrl.search, origin));
}

export const config = { matcher: "/api/admin/:path*" };

function staffApiOrigin(): URL | null {
  const value = process.env.API_ORIGIN;
  if (!value) return null;
  const url = new URL(value);
  const local = url.hostname === "localhost" || url.hostname === "127.0.0.1";
  // The session cookie travels with the request, so it must never cross the network in the clear.
  if (url.protocol !== "https:" && !local) throw new Error("API_ORIGIN must use https");
  return url;
}
