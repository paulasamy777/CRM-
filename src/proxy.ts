import { NextResponse, type NextRequest } from "next/server";
import { PATH_HEADER } from "@/lib/auth/next";

/**
 * Pages learn which path was asked for, so sign-in can bring the person back to it.
 * It is not an authorization check: every page and the API do that.
 */
export function proxy(request: NextRequest) {
  const { pathname, searchParams } = request.nextUrl;
  const search = new URLSearchParams(searchParams);
  search.delete("_rsc");
  const headers = new Headers(request.headers);
  headers.set(PATH_HEADER, pathname + (search.size ? `?${search}` : ""));
  return NextResponse.next({ request: { headers } });
}

export const config = { matcher: ["/((?!api/|_next/|images/|.*\\.[a-z0-9]+$).*)"] };
