import { NextResponse, type NextRequest } from "next/server";
import { PATH_HEADER } from "@/lib/auth/next";

/**
 * Two small jobs. It is not an authorization check: every page and the API do that.
 *
 * 1. Only the public website may call /api/v1 from a browser (ENG-02).
 * 2. Pages learn which path was asked for, so sign-in can bring the person back to it.
 */
export function proxy(request: NextRequest) {
  const { pathname, searchParams } = request.nextUrl;
  if (pathname.startsWith("/api/v1/")) return withCors(request);
  const search = new URLSearchParams(searchParams);
  search.delete("_rsc");
  const headers = new Headers(request.headers);
  headers.set(PATH_HEADER, pathname + (search.size ? `?${search}` : ""));
  return NextResponse.next({ request: { headers } });
}

export const config = { matcher: ["/api/v1/:path*", "/((?!api/|_next/|images/|.*\\.[a-z0-9]+$).*)"] };

function withCors(request: NextRequest) {
  const website = new URL(process.env.WEBSITE_ORIGIN || "http://localhost:3001").origin;
  const response = request.method === "OPTIONS" ? new NextResponse(null, { status: 204 }) : NextResponse.next();
  response.headers.set("Vary", "Origin");
  if (request.headers.get("origin") !== website) return response;
  response.headers.set("Access-Control-Allow-Origin", website);
  response.headers.set("Access-Control-Allow-Methods", "GET, POST, PUT, PATCH");
  response.headers.set("Access-Control-Allow-Headers", "Authorization, Content-Type, Idempotency-Key");
  response.headers.set("Access-Control-Expose-Headers", "Retry-After");
  response.headers.set("Access-Control-Max-Age", "600");
  return response;
}
