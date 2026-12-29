import "server-only";
import JSZip from "jszip";
import { and, eq } from "drizzle-orm";
import { ApiError } from "@/lib/api/errors";
import type { BulkTarget, ListParams } from "@/lib/api/list";
import type { BookingRow } from "@/lib/api/schemas/booking";
import type { ExportFormat } from "@/lib/api/schemas/export";
import { REPORT_KINDS } from "@/lib/api/schemas/report";
import type { RequestRow } from "@/lib/api/schemas/request";
import { cairoDate, formatDate, formatDateRange, formatDateTime } from "@/lib/dates";
import { formatEgp } from "@/lib/money";
import { formatPhone } from "@/lib/phone";
import { REPORTS } from "@/lib/reports";
import { formatMonth, QUOTE_STATUS, sourceLabel, tripLength } from "@/lib/requestText";
import { bookingStatus, getStatus, paymentStatus } from "@/lib/statuses";
import { addAudit } from "./audit";
import { anyOf, bookingScope, codeOf, isActive, listBookings, loadBooking, loadBookings, targetIds, unpaidOf, type LoadedBooking } from "./bookings";
import { db } from "./db";
import { forbidden, invalid, notFound } from "./errors";
import { familyName } from "./family-session";
import { filesById, privateUrl, readFileBytes, saveBytes } from "./files";
import { METHODS } from "./payments";
import { MUTED, Pdf, toPdf } from "./pdf";
import { getReport, isSent } from "./reports";
import { listRequests } from "./requests";
import { bookings, cancellations } from "./schema";
import { can, type Staff } from "./session";
import type { Cell, Column, Sheet } from "./sheet";
import { toXlsx } from "./xlsx";

/** One file at a time in memory, so very long lists are refused with a clear message. */
const MAX_ROWS = 20_000;
/** A PDF is for reading and printing. This is about 200 pages. */
const MAX_PDF_ROWS = 3000;
const MAX_ZIP_BYTES = 300 * 1024 * 1024;
const MAX_ZIP_BOOKINGS = 1000;
const tooBig = () => new ApiError(413, "too_large", "These files are too big for one ZIP. Choose one trip or fewer bookings.");
const TYPES = { xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", pdf: "application/pdf", zip: "application/zip" };
const EVERYTHING = { page: 1, pageSize: MAX_ROWS };

type Field<T> = Column & { value: (row: T) => Cell };
const field = <T>(label: string, width: number, value: (row: T) => Cell, more: Partial<Column> = {}): Field<T> => ({ label, width, value, kind: "text", ...more });

/** The names are the ids of the columns on the screen, so a file has the columns that are shown, in their order (DSH-45). */
const BOOKING_FIELDS: Record<string, Field<BookingRow>[]> = {
  student: [field("Student", 26, (row) => row.travellerName), field("Grade", 11, (row) => row.grade), field("Booked by", 24, (row) => row.bookerName)],
  payment: [field("Payment", 15, (row) => paymentStatus(row.installments).label)],
  due: [field("Due", 14, (row) => row.nextDueDate, { kind: "date" })],
  document: [field("ID", 16, (row) => getStatus("document", row.document).label)],
  permission: [field("Permission slip", 22, (row) => getStatus("permission", row.permission).label)],
  room: [field("Room with", 24, (row) => (row.room.friend ? `${row.room.friend}${row.room.state === "waiting" ? " (waiting)" : ""}` : null))],
  status: [field("Status", 20, (row) => getStatus("booking", bookingStatus(row.status, row.permission)).label)],
  code: [field("Booking code", 14, (row) => row.code)],
  trip: [field("Trip", 26, (row) => row.tripName)],
  outstanding: [field("Unpaid", 16, (row) => row.outstanding, { kind: "egp", total: true })],
  booked: [field("Booked", 14, (row) => cairoDate(new Date(row.createdAt)), { kind: "date" })],
  phone: [field("Parent phone", 17, (row) => formatPhone(row.bookerPhone))],
  bus: [field("Bus seat", 18, (row) => row.busSeat)],
};
const REQUEST_FIELDS: Record<string, Field<RequestRow>[]> = {
  school: [field("School", 30, (row) => row.schoolName), field("Contact", 22, (row) => row.contactName)],
  asked: [field("Destination", 18, (row) => row.destination), field("Month", 17, (row) => formatMonth(row.month)), field("Students", 11, (row) => row.students, { kind: "count", total: true })],
  received: [field("Received", 14, (row) => cairoDate(new Date(row.receivedAt)), { kind: "date" })],
  status: [field("Stage", 13, (row) => getStatus("request", row.stage).label), field("Quote", 24, (row) => (row.stage === "lost" ? row.lostReason : row.quote ? QUOTE_STATUS[row.quote.status].label : null))],
  source: [field("Source", 15, (row) => sourceLabel(row.source))],
  owner: [field("Owner", 20, (row) => row.owner?.name ?? null)],
  total: [field("Quote total", 18, (row) => row.quote?.total ?? null, { kind: "egp", total: true })],
  length: [field("Length", 18, (row) => tripLength(row.days))],
};

/** Food needs are private, so they are in no general export, also when the column is on (design 9.3). */
function pickFields<T>(fields: Record<string, Field<T>[]>, wanted: readonly string[] | undefined): Field<T>[] {
  const ids = wanted?.filter((id) => id in fields);
  return (ids?.length ? ids : Object.keys(fields)).flatMap((id) => fields[id]);
}

const plural = (count: number, one: string) => `${count.toLocaleString("en-US")} ${count === 1 ? one : `${one}s`}`;

/** What the file holds, in words, so it still makes sense next month. */
function describe({ from, to, q, view, filters = {} }: ListParams, count: string): string[] {
  const active = Object.entries(filters).filter(([, values]) => values.length).map(([name]) => name);
  return [
    from && to ? formatDateRange(from, to) : from ? `From ${formatDate(from)}` : to ? `Until ${formatDate(to)}` : "All dates",
    count,
    ...(q ? [`Search: ${q}`] : []),
    ...(view || active.length ? [`Filtered by ${[view && view.replaceAll("-", " "), ...active].filter(Boolean).join(", ")}`] : []),
  ];
}

function toSheet<T>(name: string, notes: string[], fields: Field<T>[], rows: T[]): Sheet {
  if (rows.length > MAX_ROWS) throw invalid("This list is too long for one file. Choose some dates or a trip first.");
  return { name, title: name, notes, columns: fields.map(({ value: _value, ...column }) => column), rows: rows.map((row) => fields.map((item) => item.value(row))) };
}

async function bookingSheet(staff: Staff, params: ListParams, columns: readonly string[] | undefined, target: BulkTarget | undefined): Promise<Sheet> {
  const { rows } = await listBookings(staff, { ...params, ...EVERYTHING });
  const ids = target ? new Set(await targetIds(staff, target)) : null;
  // Ticked rows can be on another page or outside the filter, so they are looked up on their own.
  const list = ids ? (await listBookings(staff, { ...EVERYTHING, sort: params.sort })).rows.filter((row) => ids.has(row.id)) : rows;
  return toSheet("Bookings", ids ? [plural(list.length, "chosen booking")] : describe(params, plural(list.length, "booking")), pickFields(BOOKING_FIELDS, columns), list);
}

async function requestSheet(params: ListParams, columns: readonly string[] | undefined): Promise<Sheet> {
  const { rows } = await listRequests({ ...params, ...EVERYTHING });
  return toSheet("Trip requests", describe(params, plural(rows.length, "request")), pickFields(REQUEST_FIELDS, columns), rows);
}

async function reportSheet(staff: Staff, kind: (typeof REPORT_KINDS)[number], params: ListParams): Promise<Sheet> {
  const spec = REPORTS[kind];
  const report = await getReport(staff, kind, params);
  const show = (value: number | undefined, format: "egp" | "count") => (value === undefined ? "—" : format === "egp" ? formatEgp(value) : value.toLocaleString("en-US"));
  const seen = (item: { key: string; optional?: boolean }) => !item.optional || item.key in report.totals;
  const columns = spec.columns.filter(seen);
  const nameOf = (row: (typeof report.rows)[number]) => row.name ?? formatMonth(row.id);
  const [first] = spec.chart.keys;
  const format = spec.columns.find((column) => column.key === first)!.format;
  return {
    name: spec.label,
    title: `Report: ${spec.label}`,
    notes: [...describe(params, spec.about)],
    columns: [{ label: spec.first, kind: "text", width: 30 }, ...columns.map((column): Column => ({ label: column.label, kind: column.format, width: 20, total: !column.noTotal }))],
    rows: report.rows.map((row) => [nameOf(row), ...columns.map((column) => row.values[column.key] ?? 0)]),
    figures: spec.totals.filter(seen).map((item) => ({ label: item.label, value: show(report.totals[item.key], item.format) })),
    chart: { title: spec.chart.title, bars: report.rows.slice(0, 15).map((row) => ({ label: nameOf(row), value: row.values[first] ?? 0, text: show(row.values[first] ?? 0, format) })) },
  };
}

/** Letters of any alphabet, digits, spaces and dashes. Anything else could mean something to a file system. */
const safeName = (text: string) => text.normalize("NFC").replace(/[^\p{L}\p{N} _-]/gu, "").trim().slice(0, 80) || "file";

/** The signed slip of one booking, with who signed, when, and which terms (WEB-53). */
export async function slipPdf({ row, trip, schoolName }: LoadedBooking): Promise<Uint8Array> {
  const pdf = await Pdf.start("Permission slip", [trip.name, codeOf(row)]);
  const at = (moment: string | undefined | null) => (moment ? formatDateTime(moment) : "—");
  pdf.heading("Trip");
  pdf.facts([["Trip", trip.name], ["Dates", formatDateRange(trip.startDate, trip.endDate)], ["Traveller", row.travellerName], ["School", schoolName ?? "—"], ["Booking", codeOf(row)], ["Date of birth", formatDate(row.dateOfBirth)]]);
  pdf.heading("Signed by the booker");
  pdf.facts([["Full name, typed as the signature", row.signedBy ?? "Not signed"], ["Date and time", at(row.signedAt?.toISOString())], ["Terms version", row.termsVersion ?? "—"], ["Status", getStatus("permission", row.permission).label]]);
  if (row.guardian) {
    const signature = row.guardianSignature;
    pdf.heading("Signed by the guardian");
    pdf.facts([["Guardian", row.guardian.name], ["WhatsApp number the code went to", formatPhone(row.guardian.phone)], ["Full name, typed as the signature", signature?.name ?? (row.permission === "signed" ? row.guardian.name : "Not signed")], ["Date and time", at(signature?.at)], ["Relation", signature ? (signature.relation === "parent" ? "Parent" : "Legal guardian") : "—"], ["Last 4 digits of the ID", signature?.idLast4 ?? "Not asked"]]);
  }
  return pdf.finish();
}

/** What was paid, when and how, with the face price only (PAY-01, UX-42). */
export async function receiptPdf(booking: LoadedBooking): Promise<Uint8Array> {
  const { row, trip, family, payments } = booking;
  if (!payments.length) throw invalid("Nothing is paid on this booking yet.");
  const refunded = (await db().select().from(cancellations).where(eq(cancellations.bookingId, row.id))).filter(isSent).reduce((total, item) => total + item.refund!.amount, 0);
  const paid = payments.reduce((total, payment) => total + payment.amount, 0);
  const left = isActive(row) ? unpaidOf(booking).reduce((total, item) => total + item.amount + item.lateFee, 0) : 0;
  const pdf = await Pdf.start("Receipt", [codeOf(row), trip.name]);
  pdf.heading("Booking");
  pdf.facts([["Traveller", row.travellerName], ["Booked by", familyName(family)], ["Trip", trip.name], ["Dates", formatDateRange(trip.startDate, trip.endDate)], ["Booking", codeOf(row)], ["Status", getStatus("booking", bookingStatus(row.status, row.permission)).label]]);
  pdf.heading("Payments");
  const nameOf = new Map(booking.installments.map((item) => [item.id, item.label]));
  await pdf.table(
    [{ label: "Date", kind: "date", width: 16 }, { label: "For", kind: "text", width: 30 }, { label: "Paid with", kind: "text", width: 20 }, { label: "Amount", kind: "egp", width: 18, total: true }],
    payments.map((payment) => [cairoDate(payment.receivedAt), nameOf.get(payment.installmentId) ?? "Payment", METHODS[payment.method], payment.amount]),
  );
  pdf.figures([{ label: "Paid", value: formatEgp(paid) }, ...(refunded ? [{ label: "Refunded", value: formatEgp(refunded) }] : []), { label: "Still to pay", value: formatEgp(left) }]);
  if (row.addons.length) pdf.paragraph(`Add-ons in this price: ${row.addons.map((addon) => addon.name).join(", ")}.`, { size: 9 });
  if (row.discount) pdf.paragraph(`Discount already taken off: ${formatEgp(row.discount)}.`, { size: 9 });
  pdf.paragraph("Fees included.", { size: 9, color: MUTED });
  return pdf.finish();
}

const EXTENSIONS: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "application/pdf": "pdf" };

/** IDs and slips in a folder for each traveller, an ID sheet, and a list of what is inside (UX-43). */
async function documentsZip(staff: Staff, params: ListParams, target: BulkTarget | undefined): Promise<{ bytes: Uint8Array; count: number }> {
  const ids = await targetIds(staff, target ?? { filter: params });
  const list = await loadBookings(db(), and(anyOf(bookings.id, ids), bookingScope(staff)));
  if (!list.length) throw invalid("There are no bookings in this list.");
  if (list.length > MAX_ZIP_BOOKINGS) throw tooBig();
  const byId = await filesById(db(), list.flatMap(({ document }) => [document.frontId, document.backId]));
  if ([...byId.values()].reduce((sum, file) => sum + file.size, 0) > MAX_ZIP_BYTES) throw tooBig();
  const zip = new JSZip();
  const manifest: string[][] = [["File", "Booking", "Traveller", "Trip", "What", "Status"]];
  for (const booking of list) {
    const { row, trip, document } = booking;
    const folder = `${codeOf(row)} ${safeName(row.travellerName)}`;
    const add = (name: string, bytes: Uint8Array, what: string, status: string) => {
      zip.file(`${folder}/${name}`, bytes);
      manifest.push([`${folder}/${name}`, codeOf(row), row.travellerName, trip.name, what, status]);
    };
    const status = getStatus("document", document.status).label;
    for (const [side, id] of [["front", document.frontId], ["back", document.backId]] as const) {
      const file = byId.get(id ?? "");
      const bytes = file && (await readFileBytes(file));
      if (file && bytes) add(`${document.type === "passport" ? "passport" : `id-${side}`}.${EXTENSIONS[file.type] ?? "bin"}`, bytes, document.type === "passport" ? "Passport" : `National ID, ${side}`, status);
    }
    if (row.signedBy) add("permission-slip.pdf", await slipPdf(booking), "Permission slip", getStatus("permission", row.permission).label);
    if (!document.frontId && document.status !== "not_required") manifest.push(["", codeOf(row), row.travellerName, trip.name, "ID or passport", status]);
  }
  const idSheet: Sheet = {
    name: "ID sheet",
    title: "ID sheet",
    notes: [plural(list.length, "traveller"), [...new Set(list.map(({ trip }) => trip.name))].join(", ")],
    columns: [{ label: "Booking", kind: "text", width: 12 }, { label: "Traveller", kind: "text", width: 28 }, { label: "Date of birth", kind: "date", width: 15 }, { label: "Nationality", kind: "text", width: 15 }, { label: "Document", kind: "text", width: 14 }, { label: "Number", kind: "text", width: 20 }, { label: "Status", kind: "text", width: 16 }],
    rows: list.map(({ row, document }) => [codeOf(row), row.travellerName, row.dateOfBirth, row.nationality, row.idType === "passport" ? "Passport" : "National ID", row.idNumber, getStatus("document", document.status).label]),
  };
  zip.file("ID sheet.pdf", await toPdf(idSheet));
  manifest.push(["ID sheet.pdf", "", "", "", "Everyone in this file", ""]);
  // A leading = + - @ would run as a formula in Excel.
  const quoted = (text: string) => `"${(/^[=+\-@\t\r]/.test(text) ? `'${text}` : text).replaceAll('"', '""')}"`;
  zip.file("manifest.csv", `\ufeff${manifest.map((line) => line.map(quoted).join(",")).join("\r\n")}\r\n`);
  return { bytes: await zip.generateAsync({ type: "uint8array", compression: "STORE" }), count: list.length };
}

/** Keeps the file for an hour and gives a link that works for a few minutes (ENG-04). */
export async function offer(bytes: Uint8Array, name: string, type: string): Promise<{ url: string; fileName: string }> {
  const file = await saveBytes(db(), bytes, { name, type, isPublic: false, expiresAt: new Date(Date.now() + 3_600_000) });
  return { url: privateUrl(file), fileName: name };
}

export interface ExportRequest {
  format: ExportFormat;
  params: ListParams;
  columns?: readonly string[];
  target?: BulkTarget;
}

/** Live data at the moment of the export, for the same people who can see the screen (UX-40). */
export async function makeExport(staff: Staff, kind: string, { format, params, columns, target }: ExportRequest): Promise<{ url: string; fileName: string }> {
  const need = (key: Parameters<typeof can>[1]) => {
    if (!can(staff, key)) throw forbidden();
  };
  const day = cairoDate();
  if (kind === "documents" || format === "zip") {
    if (kind !== "documents" || format !== "zip") throw notFound("this export");
    need("bookings.view");
    need("documents.review");
    const { bytes, count } = await documentsZip(staff, params, target);
    await addAudit(db(), staff, { area: "booking", record: { id: "export", label: "IDs and permission slips" }, action: "Downloaded as ZIP", after: plural(count, "booking") });
    return offer(bytes, `tripit-ids-and-slips-${day}.zip`, TYPES.zip);
  }
  if (kind === "receipt") {
    need("bookings.view");
    need("payments.view");
    const id = target && "ids" in target ? target.ids[0] : "";
    const booking = await loadBooking(db(), id, bookingScope(staff));
    return offer(await receiptPdf(booking), `tripit-receipt-${codeOf(booking.row)}.pdf`, TYPES.pdf);
  }
  const report = REPORT_KINDS.find((item) => kind === `report-${item}`);
  let sheet: Sheet;
  if (kind === "bookings") {
    need("bookings.view");
    sheet = await bookingSheet(staff, params, columns, target);
  } else if (kind === "requests") {
    need("requests.view");
    sheet = await requestSheet(params, columns);
  } else if (report) {
    need("reports.view");
    sheet = await reportSheet(staff, report, params);
  } else throw notFound("this export");
  if (format === "pdf" && sheet.rows.length > MAX_PDF_ROWS) throw invalid("This list is too long for a PDF. Use Excel, or choose some dates or a trip first.");
  return offer(format === "pdf" ? await toPdf(sheet) : await toXlsx(sheet), `tripit-${kind}-${day}.${format}`, TYPES[format]);
}
