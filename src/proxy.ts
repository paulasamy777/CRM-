import { NextResponse, type NextRequest } from "next/server";
import { PATH_HEADER } from "@/lib/auth/next";

/**
 * Two small jobs. It is not an authorization check: every page and the API do that.
 *
 * 1. /api/admin/* goes to the staff API. The browser only ever calls its own host, so the
 *    session cookie stays first-party (design 3.2). It runs per request, so API_ORIGIN can be
 *    set when the server starts.
 * 2. Pages learn which path was asked for, so sign-in can bring the person back to it.
 */
export function proxy(request: NextRequest) {
  const { pathname, searchParams } = request.nextUrl;
  if (pathname.startsWith("/api/admin/")) {
    const origin = staffApiOrigin();
    return origin ? NextResponse.rewrite(new URL(pathname + request.nextUrl.search, origin)) : NextResponse.next();
  }
  const search = new URLSearchParams(searchParams);
  search.delete("_rsc");
  const headers = new Headers(request.headers);
  headers.set(PATH_HEADER, pathname + (search.size ? `?${search}` : ""));
  return NextResponse.next({ request: { headers } });
}

export const config = { matcher: ["/api/admin/:path*", "/((?!api/|_next/|images/|.*\\.[a-z0-9]+$).*)"] };

function staffApiOrigin(): URL | null {
  const value = process.env.API_ORIGIN;
  if (!value) return null;
  const url = new URL(value);
  const local = url.hostname === "localhost" || url.hostname === "127.0.0.1";
  // The session cookie travels with the request, so it must never cross the network in the clear.
  if (url.protocol !== "https:" && !local) throw new Error("API_ORIGIN must use https");
  return url;
}
