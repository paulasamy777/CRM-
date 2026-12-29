import type { AdminApi } from "../http";
import type { BulkResult } from "../schemas/bulk";
import type { DocumentChecks, DocumentDetail, DocumentRow } from "../schemas/document";
import { addHistory, checkVersion, db, newId, tripOf, type BookingRecord } from "./db";
import { now } from "./db/clock";
import { invalid, listRows, notFound, respond } from "./runtime";
import { currentMockStaff } from "./session";

const sent = () => db().bookings.filter((booking) => booking.document.submittedAt);

/** A one-page sample, because families may also send a PDF (WEB-92). */
const samplePdf = () =>
  URL.createObjectURL(
    new Blob(
      [
        "%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n",
        "3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 420 300]/Contents 4 0 R/Resources<</Font<</F 5 0 R>>>>>>endobj\n",
        "4 0 obj<</Length 48>>stream\nBT /F 28 Tf 85 150 Td (SAMPLE PASSPORT) Tj ET   \nendstream endobj\n",
        "5 0 obj<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>endobj\ntrailer<</Size 6/Root 1 0 R>>\n%%EOF",
      ],
      { type: "application/pdf" },
    ),
  );

/** Samples of every answer a reader could give, and of none at all. */
function checksOf(booking: BookingRecord): DocumentChecks | null {
  if (booking.document.status !== "submitted") return null;
  const sample = booking.number % 4;
  if (sample === 1) return null;
  return { name: true, dateOfBirth: sample !== 2, readable: true };
}

function toRow(booking: BookingRecord): DocumentRow {
  const { document } = booking;
  const trip = tripOf(booking);
  return {
    id: document.id,
    bookingId: booking.id,
    travellerName: booking.traveller.name,
    type: document.type,
    status: document.status,
    resubmitted: document.resubmitted,
    tripId: trip.id,
    tripName: trip.basics.name,
    submittedAt: document.submittedAt!,
    deadline: trip.documents.deadline,
    checks: checksOf(booking),
    rejectionReason: document.status === "rejected" ? (document.rejection?.reason ?? null) : null,
    reviewedBy: document.reviewedBy,
    reviewedAt: document.reviewedAt,
  };
}

function toDetail(booking: BookingRecord): DocumentDetail {
  const { document, traveller } = booking;
  return {
    ...toRow(booking),
    version: booking.version,
    // A passport has one page. The samples are drawings, never a real card (WEB-91).
    files:
      document.type === "passport"
        ? [{ side: "front", url: booking.number % 2 ? "/images/mock/id-front.webp" : samplePdf(), kind: booking.number % 2 ? "image" : "pdf" }]
        : [
            { side: "front", url: "/images/mock/id-front.webp", kind: "image" },
            { side: "back", url: "/images/mock/id-back.webp", kind: "image" },
          ],
    traveller: {
      name: traveller.name,
      dateOfBirth: traveller.dateOfBirth,
      idNumber: traveller.idNumber,
      grade: traveller.grade,
      schoolName: db().schools.find((school) => school.id === traveller.schoolId)?.name ?? null,
    },
    rejectedSides: document.status === "rejected" ? (document.rejection?.sides ?? []) : [],
  };
}

function find(id: string): BookingRecord {
  const booking = sent().find((item) => item.document.id === id);
  if (!booking) throw notFound("this upload");
  return booking;
}

function decide(booking: BookingRecord, status: "approved" | "rejected", rejection: BookingRecord["document"]["rejection"]) {
  if (booking.document.status !== "submitted") throw invalid("Someone has already reviewed this upload.");
  Object.assign(booking.document, { status, rejection, reviewedBy: currentMockStaff().user.name, reviewedAt: now() });
  addHistory(booking, { action: "ID", before: "Waiting review", after: status === "approved" ? "Approved" : "Rejected", reason: rejection?.reason ?? null });
}

export const documentsMock: AdminApi["documents"] = {
  list: (params, signal) =>
    respond(
      () =>
        listRows(sent().map(toRow), params, {
          search: (row) => [row.travellerName, row.tripName],
          filters: { trip: (row, value) => row.tripId === value, type: (row, value) => row.type === value },
          views: { submitted: (row) => row.status === "submitted", approved: (row) => row.status === "approved", rejected: (row) => row.status === "rejected" },
          sorts: { name: (row) => row.travellerName, trip: (row) => row.tripName, uploaded: (row) => row.submittedAt, deadline: (row) => row.deadline, reviewed: (row) => row.reviewedAt },
          defaultSort: "uploaded",
          date: (row) => row.submittedAt,
        }),
      { signal },
    ),
  queue: (signal) =>
    respond(
      () => ({
        ids: sent()
          .filter((booking) => booking.document.status === "submitted")
          .toSorted((a, b) => a.document.submittedAt!.localeCompare(b.document.submittedAt!))
          .map((booking) => booking.document.id),
      }),
      { signal },
    ),
  get: (id, signal) => respond(() => toDetail(find(id)), { signal }),
  approve: (id, { version }) =>
    respond(
      () => {
        const booking = find(id);
        checkVersion(booking, version);
        decide(booking, "approved", null);
        return toDetail(booking);
      },
      { write: true },
    ),
  reject: (id, { version, reason, sides }) =>
    respond(
      () => {
        const booking = find(id);
        checkVersion(booking, version);
        if (!reason || sides.length === 0) throw invalid("Say why, and which side.");
        decide(booking, "rejected", { reason, sides });
        booking.messages.push({ id: newId("msg"), at: now(), name: "ID rejected", channel: "whatsapp", status: "sent" });
        return toDetail(booking);
      },
      { write: true },
    ),
  bulkApprove: (ids) =>
    respond(
      () => {
        const result: BulkResult = { done: [], failed: [] };
        for (const id of ids) {
          const booking = find(id);
          const checks = checksOf(booking);
          if (checks && Object.values(checks).every(Boolean)) {
            decide(booking, "approved", null);
            result.done.push(id);
          } else {
            result.failed.push({ id, name: booking.traveller.name, reason: "Open it and check it by hand" });
          }
        }
        return result;
      },
      { write: true },
    ),
};
