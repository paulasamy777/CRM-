import { cairoDate, formatDateTime } from "../../dates";
import type { AdminApi } from "../http";
import { db } from "./db";
import { toBookingRow } from "./bookings";
import { now } from "./db/clock";
import { respond } from "./runtime";

/** A one-page PDF with a few lines of text, enough to see the download work. */
function samplePdf(lines: string[]): string {
  const safe = lines.map((line) => line.replace(/[^\x20-\x7e]/g, "-").replace(/([\\()])/g, "\\$1"));
  const text = `BT /F1 14 Tf 56 780 Td 22 TL ${safe.map((line) => `(${line}) Tj T*`).join(" ")} ET`;
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
    `<< /Length ${text.length} >>\nstream\n${text}\nendstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ];
  let file = "%PDF-1.4\n";
  const offsets = objects.map((object, i) => {
    const offset = file.length;
    file += `${i + 1} 0 obj\n${object}\nendobj\n`;
    return offset;
  });
  const start = file.length;
  file += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.map((offset) => `${String(offset).padStart(10, "0")} 00000 n \n`).join("")}`;
  return `${file}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${start}\n%%EOF`;
}

const quote = (value: unknown) => {
  const text = String(value ?? "");
  // A leading = + - @ would run as a formula in Excel.
  return `"${(/^[=+\-@]/.test(text) ? `'${text}` : text).replaceAll('"', '""')}"`;
};

function sampleCsv(): string {
  const rows = db().bookings.slice(0, 50).map(toBookingRow);
  const lines = rows.map((row) => [row.code, row.travellerName, row.tripName, row.status, row.outstanding / 100].map(quote).join(","));
  return ["Booking,Student,Trip,Status,Unpaid (EGP)", ...lines].join("\r\n");
}

/** The real server makes branded files. The mock makes small samples, and says so in the file name. */
export const exportsMock: AdminApi["exports"] = {
  create: ({ kind, format }) =>
    respond(
      () => {
        const isSheet = format === "xlsx";
        const content = isSheet
          ? sampleCsv()
          : samplePdf([`TripIt sample export: ${kind}`, `Made ${formatDateTime(now())}, Cairo time`, "The real file comes from the server, with the logo, filters and live data."]);
        const blob = new Blob([content], { type: isSheet ? "text/csv" : "application/pdf" });
        return { url: URL.createObjectURL(blob), fileName: `sample-${kind}-${cairoDate()}.${isSheet ? "csv" : "pdf"}` };
      },
      { write: true },
    ),
};
