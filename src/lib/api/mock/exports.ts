import { cairoDate, formatDateTime } from "../../dates";
import type { AdminApi } from "../http";
import { codeOf, db } from "./db";
import { toBookingRow } from "./bookings";
import { now } from "./db/clock";
import { respond } from "./runtime";

/** A one-page PDF with a few lines of text, enough to see the download work. */
export function samplePdf(lines: string[]): string {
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

const crcOf = (bytes: Uint8Array) => {
  let crc = ~0;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
  }
  return ~crc >>> 0;
};

/** A ZIP that holds one text file, not compressed. */
function sampleZip(name: string, text: string): Uint8Array<ArrayBuffer> {
  const [file, body] = [new TextEncoder().encode(name), new TextEncoder().encode(text)];
  // Time, date, checksum, two sizes and the length of the name are the same in both headers.
  const shared = (view: DataView, at: number) => {
    view.setUint16(at + 2, 0x21, true);
    view.setUint32(at + 4, crcOf(body), true);
    view.setUint32(at + 8, body.length, true);
    view.setUint32(at + 12, body.length, true);
    view.setUint16(at + 16, file.length, true);
  };
  const [local, central, end] = [30, 46, 22].map((size) => new DataView(new ArrayBuffer(size)));
  local.setUint32(0, 0x04034b50, true);
  local.setUint16(4, 20, true);
  shared(local, 10);
  central.setUint32(0, 0x02014b50, true);
  central.setUint16(4, 20, true);
  central.setUint16(6, 20, true);
  shared(central, 12);
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, 1, true);
  end.setUint16(10, 1, true);
  end.setUint32(12, central.byteLength + file.length, true);
  end.setUint32(16, local.byteLength + file.length + body.length, true);
  const parts = [local, file, body, central, file, end].map((part) => (part instanceof DataView ? new Uint8Array(part.buffer) : part));
  const zip = new Uint8Array(parts.reduce((size, part) => size + part.length, 0));
  let offset = 0;
  for (const part of parts) {
    zip.set(part, offset);
    offset += part.length;
  }
  return zip;
}

/** UX-43 asks for a list of every file inside. The mock has the list, and no photos. */
const sampleManifest = () =>
  ["File,Traveller,Status", ...db().bookings.filter((booking) => booking.document.submittedAt).slice(0, 50).map((booking) => [`${codeOf(booking)}-id`, booking.traveller.name, booking.document.status].map(quote).join(","))].join("\r\n");

const TYPES = { xlsx: "text/csv", pdf: "application/pdf", zip: "application/zip" };

/** The real server makes branded files. The mock makes small samples, and says so in the file name. */
export const exportsMock: AdminApi["exports"] = {
  create: ({ kind, format }) =>
    respond(
      () => {
        const content =
          format === "xlsx"
            ? sampleCsv()
            : format === "zip"
              ? sampleZip("manifest.csv", sampleManifest())
              : samplePdf([`TripIt sample export: ${kind}`, `Made ${formatDateTime(now())}, Cairo time`, "The real file comes from the server, with the logo, filters and live data."]);
        const blob = new Blob([content], { type: TYPES[format] });
        return { url: URL.createObjectURL(blob), fileName: `sample-${kind}-${cairoDate()}.${format === "xlsx" ? "csv" : format}` };
      },
      { write: true },
    ),
};
