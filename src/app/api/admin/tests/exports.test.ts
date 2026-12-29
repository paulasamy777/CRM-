import { eq, sql } from "drizzle-orm";
import JSZip from "jszip";
import { PDFDocument } from "pdf-lib";
import { describe, expect, it } from "vitest";
import { httpApi as api } from "@/lib/api/http";
import type { ExportInput } from "@/lib/api/schemas/export";
import { REPORT_KINDS } from "@/lib/api/schemas/report";
import { db } from "@/server/db";
import { deleteExpiredFiles } from "@/server/files";
import { auditLog, bookings, families, files } from "@/server/schema";
import { website } from "../../v1/tests/website";
import { GET as openFile } from "../../files/[id]/route";
import { failsWith, MANAGER, signInAs, url, useRealApi } from "./browser";

const FAYOUM = { trip: ["trp-fayoum-desert-escape"] };

describe.skipIf(!url)("exports", { timeout: 30_000 }, () => {
  useRealApi();

  async function download(input: Omit<ExportInput, "params"> & Partial<ExportInput>) {
    const { url: link, fileName } = await api.exports.create({ params: { page: 1, pageSize: 50 }, ...input });
    const address = new URL(link, "http://crm.test");
    const response = await openFile(new Request(address), { params: Promise.resolve({ id: address.pathname.split("/").at(-1)! }) });
    expect(response.status).toBe(200);
    return { fileName, bytes: new Uint8Array(await response.arrayBuffer()), type: response.headers.get("content-type"), link };
  }
  const sheetOf = async (bytes: Uint8Array) => (await JSZip.loadAsync(bytes)).file("xl/worksheets/sheet1.xml")!.async("string");

  it("puts the filtered bookings and the visible columns in Excel, in their order", async () => {
    const list = await api.bookings.list({ page: 1, pageSize: 200, filters: FAYOUM });
    const file = await download({ kind: "bookings", format: "xlsx", params: { page: 1, pageSize: 50, filters: FAYOUM }, columns: ["code", "student", "outstanding", "food"] });
    expect(file.fileName).toMatch(/^tripit-bookings-\d{4}-\d\d-\d\d\.xlsx$/);
    const sheet = await sheetOf(file.bytes);
    expect([...sheet.matchAll(/<c r="[A-Z]5"[^>]*><is><t[^>]*>([^<]*)/g)].map((match) => match[1])).toEqual(["Booking code", "Student", "Grade", "Booked by", "Unpaid"]);
    expect(sheet.match(/<row /g)).toHaveLength(list.rowCount + 5); // title, 2 notes, header, total
    const total = list.rows.reduce((sum, row) => sum + row.outstanding, 0);
    expect(sheet).toContain(`<v>${total / 100}</v>`);
    expect(sheet).not.toMatch(/Food|Vegetarian|nuts/);
  });

  it("keeps a name that looks like a formula as text", async () => {
    await db().update(bookings).set({ travellerName: "=1+1 <b>" }).where(eq(bookings.id, "bkg-10450"));
    const sheet = await sheetOf((await download({ kind: "bookings", format: "xlsx", target: { ids: ["bkg-10450"] }, columns: ["student"] })).bytes);
    expect(sheet).toContain('t="inlineStr"><is><t xml:space="preserve">=1+1 &lt;b&gt;</t>');
  });

  it("makes PDFs with Arabic names in them", async () => {
    await db().update(bookings).set({ travellerName: "يوسف حامد" }).where(eq(bookings.id, "bkg-10450"));
    const { bytes, type } = await download({ kind: "bookings", format: "pdf" });
    expect(type).toBe("application/pdf");
    expect((await PDFDocument.load(bytes)).getPageCount()).toBeGreaterThan(1);
    await download({ kind: "requests", format: "pdf" });
  });

  it.each(REPORT_KINDS)("exports the %s report both ways", async (kind) => {
    for (const format of ["xlsx", "pdf"] as const) expect((await download({ kind: `report-${kind}`, format })).bytes.length).toBeGreaterThan(1000);
  });

  it("zips the IDs and slips with a list, and writes it down", async () => {
    const { bytes } = await download({ kind: "documents", format: "zip", params: { page: 1, pageSize: 50, filters: FAYOUM } });
    const names = Object.keys((await JSZip.loadAsync(bytes)).files);
    expect(names).toEqual(expect.arrayContaining(["manifest.csv", "ID sheet.pdf", expect.stringMatching(/^TP-10450 .+\/id-front\.\w+$/), expect.stringMatching(/^TP-10450 .+\/permission-slip\.pdf$/)]));
    expect(await db().select().from(auditLog).where(eq(auditLog.action, "Downloaded as ZIP"))).toHaveLength(1);
  });

  it("makes a receipt for staff and for the family, and for no other family", async () => {
    expect((await download({ kind: "receipt", format: "pdf", target: { ids: ["bkg-10450"] } })).fileName).toBe("tripit-receipt-TP-10450.pdf");
    await expect(download({ kind: "receipt", format: "pdf", target: { ids: ["bkg-10462"] } })).rejects.toEqual(failsWith(422)); // held, nothing paid
    const login = async (id: string) => {
      const [{ email }] = await db().select({ email: families.email }).from(families).innerJoin(bookings, eq(bookings.familyId, families.id)).where(eq(bookings.id, id));
      return (await website.post("/auth/login", { identifier: email, password: "a-demo-password" })).body.token as string;
    };
    expect((await website.get("/me/trips/TP-10450/receipt", { token: await login("bkg-10450") })).body.url).toMatch(/^http.+signature=/);
    expect((await website.get("/me/trips/TP-10450/receipt", { token: await login("bkg-10451") })).status).toBe(404);
  });

  it("keeps an export for an hour only", async () => {
    await download({ kind: "requests", format: "xlsx" });
    expect(await deleteExpiredFiles()).toBe(0);
    const [made] = await db().select().from(files).where(sql`${files.expiresAt} is not null`);
    await db().update(files).set({ expiresAt: new Date(0) }).where(eq(files.id, made.id));
    expect(await deleteExpiredFiles()).toBe(1);
  });

  it("asks for the right to export and to see the data", async () => {
    await expect(download({ kind: "nothing", format: "pdf" })).rejects.toEqual(failsWith(404));
    await expect(download({ kind: "bookings", format: "zip" })).rejects.toEqual(failsWith(404));
    await signInAs(MANAGER); // sees bookings, but may not export
    await expect(download({ kind: "bookings", format: "pdf" })).rejects.toEqual(failsWith(403));
  });
});
