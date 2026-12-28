// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { createQueryClient } from "../query/client";
import { ApiError } from "./errors";
import { toQuery } from "./list";
import { listRows } from "./mock/runtime";
import { mockApi } from "./mock";
import { request } from "./request";
import { navCountsSchema, staffSessionSchema } from "./schemas/session";

afterEach(() => {
  vi.unstubAllGlobals();
  window.history.replaceState(null, "", "/");
});

const answer = (body: unknown, init?: ResponseInit) => {
  const fetchMock = vi.fn(async (_url: string, _init: RequestInit) => new Response(JSON.stringify(body), init));
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
};

describe("request", () => {
  const schema = z.object({ total: z.number().int() });

  it("sends the CSRF and idempotency headers on a write", async () => {
    document.cookie = "tripit_csrf=abc";
    const fetchMock = answer({ total: 1 });
    await request("/refunds", { method: "POST", body: { a: 1 }, idempotencyKey: "key-1", schema });
    const [url, init] = fetchMock.mock.calls[0];
    const headers = init.headers as Headers;
    expect(url).toBe("/api/admin/refunds");
    expect(headers.get("X-CSRF-Token")).toBe("abc");
    expect(headers.get("Idempotency-Key")).toBe("key-1");
  });

  it("maps an API error to its message and fields", async () => {
    answer({ error: { code: "invalid", message: "Check the amount", fields: { amount: "Too high" } } }, { status: 422 });
    await expect(request("/x", { schema })).rejects.toMatchObject({ status: 422, message: "Check the amount", fields: { amount: "Too high" } });
  });

  it("refuses a response that breaks the contract", async () => {
    answer({ total: 10.5 });
    await expect(request("/x", { schema })).rejects.toMatchObject({ code: "invalid_response" });
  });

  it("explains a lost connection", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("failed")));
    await expect(request("/x", { schema })).rejects.toMatchObject({ code: "network" });
  });
});

describe("lists", () => {
  it("builds a query string with repeated filters", () => {
    expect(toQuery({ q: "ali", page: 2, filters: { school: ["a", "b"] } })).toBe("?q=ali&page=2&school=a&school=b");
    expect(toQuery()).toBe("");
  });

  it("filters, counts views, sorts with empty values last, and pages", () => {
    const rows = [
      { name: "B", due: null, paid: 1 },
      { name: "A", due: "2027-01-02", paid: 2 },
      { name: "C", due: "2027-01-01", paid: 3 },
    ];
    const config = {
      views: { all: () => true, due: (r: (typeof rows)[number]) => r.due !== null },
      sorts: { due: (r: (typeof rows)[number]) => r.due },
      totals: { paid: (r: (typeof rows)[number]) => r.paid },
    };
    const page = listRows(rows, { sort: "-due", pageSize: 2 }, config);
    expect(page.rows.map((r) => r.name)).toEqual(["A", "C"]);
    expect(page).toMatchObject({ rowCount: 3, viewCounts: { all: 3, due: 2 }, totals: { paid: 6 } });
  });

  it("finds a phone in either form", () => {
    const rows = [{ phone: "+201001234567" }];
    expect(listRows(rows, { q: "0100 123" }, { search: (r) => [r.phone] }).rowCount).toBe(1);
  });
});

describe("mock adapter", () => {
  it("answers in the shape of the contract", async () => {
    staffSessionSchema.parse(await mockApi.session.me());
    navCountsSchema.parse(await mockApi.session.navCounts());
  });

  it("can show an error on any page", async () => {
    window.history.replaceState(null, "", "/?mock=error");
    await expect(mockApi.session.me()).rejects.toMatchObject({ status: 500 });
  });
});

it("reports a lost session once for every call that answers 401", async () => {
  const onSignedOut = vi.fn();
  const client = createQueryClient(onSignedOut);
  await client
    .fetchQuery({ queryKey: ["x"], queryFn: () => Promise.reject(new ApiError(401, "unauthenticated", "Sign in")) })
    .catch(() => undefined);
  expect(onSignedOut).toHaveBeenCalledOnce();
});
