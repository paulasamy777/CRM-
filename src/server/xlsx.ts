import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import JSZip from "jszip";
import { daysBetween, formatDateTime } from "@/lib/dates";
import type { Cell, Column, Sheet } from "./sheet";

const xml = (text: string) =>
  text
    // Characters that XML does not allow would make Excel refuse the file.
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, "")
    .replace(/[<>&"]/g, (char) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;" })[char]!);

function letters(index: number): string {
  const rest = Math.floor(index / 26);
  return (rest ? letters(rest - 1) : "") + String.fromCharCode(65 + (index % 26));
}

/** The styles in styles.xml, by their place in the list. */
const STYLE = { normal: 0, title: 1, note: 2, header: 3, headerEnd: 4, text: 5, egp: 6, count: 7, date: 8, totalText: 9, totalEgp: 10, totalCount: 11 };
const HEADER_ROW = 5;

/** Texts are stored as text, so a name that starts with "=" never runs as a formula. */
function cell(ref: string, value: Cell, kind: Column["kind"], style: number): string {
  if (value === null || value === "") return `<c r="${ref}" s="${style}"/>`;
  if (typeof value === "number") return `<c r="${ref}" s="${style}"><v>${kind === "egp" ? value / 100 : value}</v></c>`;
  if (kind === "date") return `<c r="${ref}" s="${style}"><v>${daysBetween("1899-12-30", value)}</v></c>`;
  return `<c r="${ref}" s="${style}" t="inlineStr"><is><t xml:space="preserve">${xml(value)}</t></is></c>`;
}

const STYLES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<numFmts count="2"><numFmt numFmtId="164" formatCode="&quot;EGP&quot;\\ #,##0.00;[Red]\\-&quot;EGP&quot;\\ #,##0.00"/><numFmt numFmtId="165" formatCode="d\\ mmm\\ yyyy"/></numFmts>
<fonts count="4"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="18"/><name val="Calibri"/></font><font><sz val="11"/><color rgb="FF6B6A62"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FF0A0A09"/><name val="Calibri"/></font></fonts>
<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFFEDB00"/></patternFill></fill></fills>
<borders count="3"><border><left/><right/><top/><bottom/><diagonal/></border><border><left/><right/><top/><bottom style="thin"><color rgb="FFE4E2DA"/></bottom><diagonal/></border><border><left/><right/><top style="medium"><color rgb="FF0A0A09"/></top><bottom/><diagonal/></border></borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="12">
<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
<xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/>
<xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1"/>
<xf numFmtId="0" fontId="3" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment vertical="center"/></xf>
<xf numFmtId="0" fontId="3" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf>
<xf numFmtId="164" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment vertical="top"/></xf>
<xf numFmtId="3" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment vertical="top"/></xf>
<xf numFmtId="165" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="top"/></xf>
<xf numFmtId="0" fontId="3" fillId="0" borderId="2" xfId="0" applyFont="1" applyBorder="1"/>
<xf numFmtId="164" fontId="3" fillId="0" borderId="2" xfId="0" applyNumberFormat="1" applyFont="1" applyBorder="1"/>
<xf numFmtId="3" fontId="3" fillId="0" borderId="2" xfId="0" applyNumberFormat="1" applyFont="1" applyBorder="1"/>
</cellXfs>
</styleSheet>`;

/** A branded workbook: logo, title, frozen header, filters, number and date formats, and totals that follow the filters (UX-40, UX-41). */
export async function toXlsx({ title, notes, columns, rows, name }: Sheet): Promise<Uint8Array> {
  const last = letters(columns.length - 1);
  const lastRow = HEADER_ROW + rows.length;
  const line = (number: number, cells: string, height?: number) => `<row r="${number}"${height ? ` ht="${height}" customHeight="1"` : ""}>${cells}</row>`;
  const body = rows.map((row, index) => line(HEADER_ROW + 1 + index, row.map((value, column) => cell(`${letters(column)}${HEADER_ROW + 1 + index}`, value, columns[column].kind, STYLE[columns[column].kind])).join("")));
  const totals = columns.map(({ kind, total }, column) => {
    const ref = `${letters(column)}${lastRow + 1}`;
    if (!total) return `<c r="${ref}" s="${STYLE.totalText}"${column === 0 ? ` t="inlineStr"><is><t>Total</t></is></c>` : "/>"}`;
    const sum = rows.reduce((amount, row) => amount + ((row[column] as number | null) ?? 0), 0);
    const letter = letters(column);
    return `<c r="${ref}" s="${kind === "egp" ? STYLE.totalEgp : STYLE.totalCount}"><f>SUBTOTAL(109,${letter}${HEADER_ROW + 1}:${letter}${lastRow})</f><v>${kind === "egp" ? sum / 100 : sum}</v></c>`;
  });
  const hasTotals = rows.length > 0 && columns.some((column) => column.total);
  const data = [
    line(1, cell("B1", title, "text", STYLE.title), 28),
    line(2, cell("B2", notes.join(" · "), "text", STYLE.note)),
    line(3, cell("B3", `Made ${formatDateTime(new Date().toISOString())}, Cairo time`, "text", STYLE.note)),
    line(HEADER_ROW, columns.map((column, index) => cell(`${letters(index)}${HEADER_ROW}`, column.label, "text", column.kind === "egp" || column.kind === "count" ? STYLE.headerEnd : STYLE.header)).join(""), 22),
    ...body,
    ...(hasTotals ? [line(lastRow + 1, totals.join(""))] : []),
  ];
  const sheet = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><sheetViews><sheetView showGridLines="0" workbookViewId="0"><pane ySplit="${HEADER_ROW}" topLeftCell="A${HEADER_ROW + 1}" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${columns.map(({ width }, index) => `<col min="${index + 1}" max="${index + 1}" width="${width}" customWidth="1"/>`).join("")}</cols><sheetData>${data.join("")}</sheetData>${rows.length ? `<autoFilter ref="A${HEADER_ROW}:${last}${lastRow}"/>` : ""}<pageSetup paperSize="9" orientation="landscape" fitToHeight="0"/><drawing r:id="rId1"/></worksheet>`;

  const relations = (items: string[][]) => `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${items.map(([type, target], index) => `<Relationship Id="rId${index + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/${type}" Target="${target}"/>`).join("")}</Relationships>`;
  const zip = new JSZip();
  zip.file("[Content_Types].xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/><Override PartName="/xl/drawings/drawing1.xml" ContentType="application/vnd.openxmlformats-officedocument.drawing+xml"/></Types>`);
  zip.file("_rels/.rels", relations([["officeDocument", "xl/workbook.xml"]]));
  zip.file("xl/workbook.xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="${xml(name.replace(/[[\]:*?/\\]/g, " ").slice(0, 31))}" sheetId="1" r:id="rId1"/></sheets>${rows.length ? `<definedNames><definedName name="_xlnm._FilterDatabase" localSheetId="0" hidden="1">'${xml(name.replace(/[[\]:*?/\\]/g, " ").slice(0, 31))}'!$A$${HEADER_ROW}:$${last}$${lastRow}</definedName></definedNames>` : ""}</workbook>`);
  zip.file("xl/_rels/workbook.xml.rels", relations([["worksheet", "worksheets/sheet1.xml"], ["styles", "styles.xml"]]));
  zip.file("xl/styles.xml", STYLES);
  zip.file("xl/worksheets/sheet1.xml", sheet);
  zip.file("xl/worksheets/_rels/sheet1.xml.rels", relations([["drawing", "../drawings/drawing1.xml"]]));
  zip.file("xl/drawings/drawing1.xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><xdr:oneCellAnchor><xdr:from><xdr:col>0</xdr:col><xdr:colOff>60000</xdr:colOff><xdr:row>0</xdr:row><xdr:rowOff>60000</xdr:rowOff></xdr:from><xdr:ext cx="590000" cy="630000"/><xdr:pic><xdr:nvPicPr><xdr:cNvPr id="1" name="TripIt"/><xdr:cNvPicPr/></xdr:nvPicPr><xdr:blipFill><a:blip xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" r:embed="rId1"/><a:stretch><a:fillRect/></a:stretch></xdr:blipFill><xdr:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="590000" cy="630000"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></xdr:spPr></xdr:pic><xdr:clientData/></xdr:oneCellAnchor></xdr:wsDr>`);
  zip.file("xl/drawings/_rels/drawing1.xml.rels", relations([["image", "../media/logo.png"]]));
  zip.file("xl/media/logo.png", await readFile(path.join(process.cwd(), "public/images/tripit-logo-ink.png")));
  return zip.generateAsync({ type: "uint8array", compression: "DEFLATE" });
}

