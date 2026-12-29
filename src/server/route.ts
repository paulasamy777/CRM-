import "server-only";
import { after } from "next/server";
import { z } from "zod";
import { isApiError } from "@/lib/api/errors";
import type { PermissionKey } from "@/lib/auth/permissions";
import { forbidden, invalid, signedOut } from "./errors";
import { loadFamily, type Family } from "./family-session";
import { can, loadStaff, SESSION_COOKIE, type Staff } from "./session";
import { sameToken } from "./secrets";

const MAX_JSON_BYTES = 1024 * 1024;

type Handler<P> = (request: Request, context: { params: Promise<P> }) => Promise<Response>;
interface Call<P> {
  request: Request;
  params: P;
}

/** JSON for data, 204 for nothing, and a Response as it is. */
function answer(result: unknown): Response {
  if (result instanceof Response) return result;
  const headers = { "Cache-Control": "no-store" };
  return result === undefined ? new Response(null, { status: 204, headers }) : Response.json(result, { headers });
}

/** SRS 7.3. Anything unexpected goes to the server log, and the person gets a plain message. */
function failure(error: unknown): Response {
  if (isApiError(error)) {
    const { status, code, message, fields, retryAfter } = error;
    return Response.json({ error: { code, message, fields } }, { status, headers: { "Cache-Control": "no-store", ...(retryAfter ? { "Retry-After": String(retryAfter) } : {}) } });
  }
  // eslint-disable-next-line no-console
  console.error(error);
  return Response.json({ error: { code: "server_error", message: "The server had a problem. Please try again.", fields: {} } }, { status: 500 });
}

/** A call that anyone may make from anywhere. */
export function publicRoute<P = object>(work: (call: Call<P>) => Promise<unknown>): Handler<P> {
  return async (request, { params }) => {
    if (process.env.VERCEL) after(async () => (await import("./worker")).workNow());
    try {
      return answer(await work({ request, params: await params }));
    } catch (error) {
      return failure(error);
    }
  };
}

/** A staff call that works without a session, such as sign-in. Another site cannot send it. */
export const openRoute = <P = object>(work: (call: Call<P>) => Promise<unknown>): Handler<P> =>
  publicRoute<P>(async (call) => {
    if (call.request.headers.get("sec-fetch-site") === "cross-site") throw forbidden();
    return work(call);
  });

/** Every other staff call: a session, the CSRF token on writes, and the permission (RBAC-01). */
export function staffRoute<P = object>(permission: PermissionKey | null, work: (call: Call<P> & { staff: Staff }) => Promise<unknown>): Handler<P> {
  return openRoute<P>(async (call) => {
    const staff = await loadStaff(readCookie(call.request, SESSION_COOKIE));
    if (!staff) throw signedOut();
    if (call.request.method !== "GET" && !sameToken(call.request.headers.get("x-csrf-token") ?? "", staff.csrfHash)) {
      throw forbidden("Your session changed. Reload the page, then try again.");
    }
    if (permission && !can(staff, permission)) throw forbidden();
    return work({ ...call, staff });
  });
}

/** A call of a signed-in family on the website. It sends a bearer token and no cookies, so no other site can use it. */
export const familyRoute = <P = object>(work: (call: Call<P> & { family: Family }) => Promise<unknown>): Handler<P> =>
  publicRoute<P>(async (call) => {
    const [, token] = /^Bearer (.+)$/.exec(call.request.headers.get("authorization") ?? "") ?? [];
    const family = await loadFamily(token);
    if (!family) throw signedOut();
    return work({ ...call, family });
  });

function readCookie(request: Request, name: string): string | undefined {
  const entry = request.headers.get("cookie")?.split("; ").find((part) => part.startsWith(`${name}=`));
  return entry?.slice(name.length + 1) || undefined;
}

/** The last address in the list is the one our own proxy added. The ones before it can be made up. */
export const clientIp = (request: Request) => request.headers.get("x-forwarded-for")?.split(",").at(-1)?.trim() || "unknown";

export async function readJson<T extends z.ZodType>(request: Request, schema: T): Promise<z.output<T>> {
  if (!request.headers.get("content-type")?.startsWith("application/json")) throw invalid("Send this as JSON.");
  const chunks: Uint8Array[] = [];
  let size = 0;
  const reader = request.body?.getReader();
  for (let part = await reader?.read(); part && !part.done; part = await reader?.read()) {
    size += part.value.byteLength;
    if (size > MAX_JSON_BYTES) throw invalid("This is too large.");
    chunks.push(part.value);
  }
  let json: unknown;
  try {
    json = JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    throw invalid("Check the fields and try again.");
  }
  const parsed = schema.safeParse(json);
  if (parsed.success) return parsed.data;
  throw invalid("Check the highlighted fields and try again.", Object.fromEntries(parsed.error.issues.map((issue) => [issue.path.join("."), issue.message])));
}
