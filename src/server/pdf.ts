import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import fontkit from "@pdf-lib/fontkit";
import { PDFDocument, rgb, type PDFFont, type PDFImage, type PDFPage } from "pdf-lib";
import { formatDate, formatDateTime } from "@/lib/dates";
import { formatEgp } from "@/lib/money";
import type { Cell, Column, Sheet } from "./sheet";

const color = (hex: string) => rgb(...(hex.match(/../g)!.map((part) => parseInt(part, 16) / 255) as [number, number, number]));
export const INK = color("0A0A09");
export const YELLOW = color("FEDB00");
export const MUTED = color("6B6A62");
export const LINE = color("E4E2DA");
export const PAPER = color("F7F6F1");
const WHITE = color("FFFFFF");
const SUBTLE = color("A6A499");

/** The font has every letter in one piece. In fonts that build letters from parts, pdf-lib puts the dots in the wrong place. */
const ARABIC = /[\u0600-\u06ff\u0750-\u077f\u08a0-\u08ff\ufb50-\ufdff\ufe70-\ufeff]/;
const readFont = (name: string) => readFile(path.join(process.cwd(), "assets/fonts", name));

interface TextOptions {
  size?: number;
  bold?: boolean;
  color?: ReturnType<typeof rgb>;
  /** Cuts the text with "…" when it is wider. */
  max?: number;
  align?: "start" | "end";
}

const MARGIN = 40;
const HEAD = 92;
/** Space at the left and right of the text in a table, together. */
const PAD = 10;

/** A branded A4 document: a header on every page, page numbers, and text in Latin and Arabic letters (UX-42). */
export class Pdf {
  page!: PDFPage;
  /** How far down the page the next thing goes. */
  y = 0;
  readonly left = MARGIN;
  readonly right: number;
  readonly bottom = 46;
  private readonly widths = new Map<string, number>();
  private constructor(
    private readonly file: PDFDocument,
    private readonly fonts: { latin: PDFFont; latinBold: PDFFont; arabic: PDFFont; arabicBold: PDFFont },
    private readonly logo: PDFImage,
    private readonly title: string,
    private readonly notes: string,
    private readonly size: [number, number],
  ) {
    this.right = size[0] - MARGIN;
  }

  static async start(title: string, notes: string[], { landscape = false } = {}): Promise<Pdf> {
    const file = await PDFDocument.create();
    file.registerFontkit(fontkit);
    file.setTitle(title);
    file.setCreator("TripIt");
    const [latin, latinBold, arabic, arabicBold, logo] = await Promise.all([...["Geist-Regular.ttf", "Geist-SemiBold.ttf", "Cairo-Regular.ttf", "Cairo-SemiBold.ttf"].map(readFont), readFile(path.join(process.cwd(), "public/images/tripit-logo.png"))]);
    const fonts = { latin: await file.embedFont(latin, { subset: true }), latinBold: await file.embedFont(latinBold, { subset: true }), arabic: await file.embedFont(arabic, { subset: true }), arabicBold: await file.embedFont(arabicBold, { subset: true }) };
    const pdf = new Pdf(file, fonts, await file.embedPng(logo), title, notes.filter(Boolean).join(" · "), landscape ? [842, 595] : [595, 842]);
    pdf.addPage();
    return pdf;
  }

  get width(): number {
    return this.right - this.left;
  }

  addPage(): void {
    this.page = this.file.addPage(this.size);
    const [width, height] = this.size;
    this.page.drawRectangle({ x: 0, y: height - HEAD + 18, width, height: HEAD - 18, color: INK });
    this.page.drawImage(this.logo, { x: MARGIN, y: height - 60, width: 43, height: 46 });
    this.y = height - 34;
    this.text(this.title, MARGIN + 60, { size: 18, bold: true, color: WHITE, max: width - MARGIN * 2 - 60 });
    this.y = height - 54;
    this.text(this.notes, MARGIN + 60, { size: 9, color: SUBTLE, max: width - MARGIN * 2 - 60 });
    this.y = height - HEAD - 10;
  }

  /** Starts a new page when this much does not fit any more. */
  need(space: number): boolean {
    if (this.y - space >= this.bottom) return false;
    this.addPage();
    return true;
  }

  private font(isArabic: boolean, bold: boolean): PDFFont {
    return isArabic ? (bold ? this.fonts.arabicBold : this.fonts.arabic) : bold ? this.fonts.latinBold : this.fonts.latin;
  }

  /** Pieces in one alphabet each, in the order they are drawn. A name in Arabic letters reads from right to left. */
  private pieces(text: string, bold: boolean): { text: string; font: PDFFont }[] {
    const clean = text.replace(/\s+/g, " ").replace(/[٠-٩]/g, (digit) => String(digit.charCodeAt(0) - 0x660)).trim();
    const parts = clean.match(new RegExp(`(${ARABIC.source}+(?: +${ARABIC.source}+)*)|((?!${ARABIC.source}).)+`, "gu")) ?? [];
    const list = parts.map((part) => ({ text: part, font: this.font(ARABIC.test(part), bold) }));
    return ARABIC.test(clean.replace(/[^\p{L}]/gu, "").at(0) ?? "") ? list.toReversed() : list;
  }

  measure(text: string, size: number, bold = false): number {
    // A width grows with the size, so one measure of each text is enough. Long tables ask for the same ones many times.
    const key = `${bold}${text}`;
    const known = this.widths.get(key) ?? this.pieces(text, bold).reduce((width, piece) => width + piece.font.widthOfTextAtSize(piece.text, 1), 0);
    this.widths.set(key, known);
    return known * size;
  }

  /** Draws one line at the height of `y`. Characters that no font has are left out. */
  text(value: string, x: number, { size = 10, bold = false, color: fill = INK, max, align = "start" }: TextOptions = {}): void {
    let text = value;
    if (max !== undefined && this.measure(text, size, bold) > max) {
      while (text && this.measure(`${text}…`, size, bold) > max) text = text.slice(0, -1);
      text = `${text.trimEnd()}…`;
    }
    let at = align === "end" ? x - this.measure(text, size, bold) : x;
    for (const piece of this.pieces(text, bold)) {
      this.page.drawText(piece.text, { x: at, y: this.y, size, font: piece.font, color: fill });
      at += piece.font.widthOfTextAtSize(piece.text, size);
    }
  }

  /** Lines that fit in a width, broken between words. */
  wrap(value: string, size: number, max: number, bold = false): string[] {
    return value.split("\n").flatMap((paragraph) => {
      const lines: string[] = [];
      let line = "";
      for (const word of paragraph.split(/\s+/).filter(Boolean)) {
        const next = line ? `${line} ${word}` : word;
        if (line && this.measure(next, size, bold) > max + 0.01) {
          lines.push(line);
          line = word;
        } else line = next;
      }
      return [...lines, line];
    });
  }

  paragraph(value: string, { size = 10, bold = false, color: fill = INK, gap = 6 }: TextOptions & { gap?: number } = {}): void {
    for (const line of this.wrap(value, size, this.width, bold)) {
      this.need(size + 5);
      this.y -= size;
      this.text(line, this.left, { size, bold, color: fill, max: this.width });
      this.y -= 5;
    }
    this.y -= gap;
  }

  heading(value: string): void {
    this.need(46);
    this.y -= 24;
    this.text(value, this.left, { size: 14, bold: true, max: this.width });
    this.y -= 12;
  }

  /** Two columns of facts: a small grey name over its value. */
  facts(list: [string, string][], columns = 2): void {
    const width = (this.width - 16 * (columns - 1)) / columns;
    for (let index = 0; index < list.length; index += columns) {
      this.need(34);
      const top = this.y;
      list.slice(index, index + columns).forEach(([label, value], column) => {
        const x = this.left + column * (width + 16);
        this.y = top - 9;
        this.text(label, x, { size: 8, color: MUTED, max: width });
        this.y = top - 23;
        this.text(value || "—", x, { size: 11, max: width });
      });
      this.y = top - 34;
    }
  }

  figures(list: { label: string; value: string }[]): void {
    const width = (this.width - 12 * (list.length - 1)) / list.length;
    const top = this.y;
    list.forEach(({ label, value }, index) => {
      const x = this.left + index * (width + 12);
      this.page.drawRectangle({ x, y: top - 52, width, height: 52, color: PAPER });
      this.y = top - 18;
      this.text(label, x + 12, { size: 9, color: MUTED, max: width - 24 });
      this.y = top - 40;
      this.text(value, x + 12, { size: 16, bold: true, max: width - 24 });
    });
    this.y = top - 70;
  }

  bars({ title, bars }: NonNullable<Sheet["chart"]>): void {
    const top = Math.max(1, ...bars.map((bar) => bar.value));
    const label = 130;
    const number = 90;
    this.heading(title);
    for (const bar of bars) {
      this.need(20);
      this.y -= 14;
      this.text(bar.label, this.left, { size: 9, max: label - 10 });
      const width = Math.max(0, (bar.value / top) * (this.width - label - number));
      if (width) this.page.drawRectangle({ x: this.left + label, y: this.y - 3, width, height: 12, color: YELLOW });
      this.text(bar.text, this.left + label + width + 6, { size: 9, bold: true });
      this.y -= 6;
    }
    this.y -= 18;
  }

  async table(columns: Column[], rows: Cell[][], { empty = "Nothing to show." } = {}): Promise<void> {
    const isNumber = (column: Column) => column.kind === "egp" || column.kind === "count";
    const show = (value: Cell, kind: Column["kind"]) => (value === null || value === "" ? "—" : typeof value === "number" ? (kind === "egp" ? formatEgp(value) : value.toLocaleString("en-US")) : kind === "date" ? formatDate(value) : value);
    const texts = rows.map((row) => row.map((value, index) => show(value, columns[index].kind)));
    const totals = columns.some((column) => column.total) && rows.length ? columns.map((column, index) => (column.total ? show(rows.reduce((sum, row) => sum + ((row[index] as number | null) ?? 0), 0), column.kind) : index === 0 ? "Total" : "")) : null;
    const { size, widths } = this.fit(columns, texts, totals);
    const height = size + 4.5;
    const linesOf = (values: string[], bold = false) => values.map((value, index) => (columns[index].kind === "text" || bold ? this.wrap(value, size, widths[index] - PAD, bold) : [value]));
    const draw = (values: string[], bold = false) => {
      const cells = linesOf(values, bold);
      const top = this.y;
      let x = this.left;
      cells.forEach((lines, index) => {
        lines.forEach((line, row) => {
          this.y = top - 6 - size - row * height;
          const end = isNumber(columns[index]);
          this.text(line, end ? x + widths[index] - PAD / 2 : x + PAD / 2, { size, bold, max: widths[index] - PAD + 0.5, align: end ? "end" : "start" });
        });
        x += widths[index];
      });
      this.y = top - this.rowHeight(cells, height);
    };
    const labels = columns.map((column) => column.label);
    const head = () => {
      const tall = this.rowHeight(linesOf(labels, true), height);
      this.page.drawRectangle({ x: this.left, y: this.y - tall, width: this.width, height: tall, color: YELLOW });
      draw(labels, true);
    };
    this.need(80);
    head();
    if (!rows.length) {
      this.y -= 20;
      this.text(empty, this.left + PAD / 2, { color: MUTED });
      this.y -= 10;
      return;
    }
    for (const [index, row] of texts.entries()) {
      // Other people use the same server while a long table is drawn.
      if (index % 10 === 9) await new Promise(setImmediate);
      if (this.need(this.rowHeight(linesOf(row), height))) head();
      draw(row);
      this.page.drawLine({ start: { x: this.left, y: this.y }, end: { x: this.right, y: this.y }, thickness: 0.5, color: LINE });
    }
    if (totals) {
      if (this.need(26)) head();
      draw(totals, true);
    }
    this.y -= 8;
  }

  private rowHeight(cells: string[][], height: number): number {
    return Math.max(...cells.map((lines) => lines.length)) * height + 7;
  }

  /** Column widths from what is in them. Numbers and dates are never cut or broken: the letters get smaller first, and long texts take more lines. */
  private fit(columns: Column[], texts: string[][], totals: string[] | null): { size: number; widths: number[] } {
    const need = columns.map((column, index) => {
      const values = [...new Set(texts.map((row) => row[index]))];
      const widest = (list: string[], bold = false) => list.reduce((width, text) => Math.max(width, this.measure(text, 1, bold)), 0);
      const words = (list: string[]) => list.flatMap((text) => text.split(" "));
      const full = Math.max(widest(values), widest([column.label, totals?.[index] ?? ""], true));
      const least = Math.max(widest(column.kind === "text" ? words(values) : values), widest([...words([column.label]), totals?.[index] ?? ""], true));
      return { full, least };
    });
    const sum = (list: number[]) => list.reduce((total, value) => total + value, 0);
    for (const size of [8.5, 7.5, 6.5, 5.5]) {
      const full = need.map((column) => column.full * size + PAD);
      const least = need.map((column) => column.least * size + PAD);
      const spare = this.width - sum(least);
      if (sum(full) <= this.width) return { size, widths: full.map((width) => width + (this.width - sum(full)) / full.length) };
      // Smaller letters are better than a table of narrow columns that all break.
      const enough = size > 6.5 ? (sum(full) - sum(least)) / 2 : 0;
      if (spare >= enough) return { size, widths: least.map((width, index) => width + (spare * (full[index] - width)) / (sum(full) - sum(least))) };
    }
    const least = need.map((column) => column.least * 5.5 + PAD);
    return { size: 5.5, widths: least.map((width) => (width / sum(least)) * this.width) };
  }

  async finish(): Promise<Uint8Array> {
    const pages = this.file.getPages();
    const made = `Made ${formatDateTime(new Date().toISOString())}, Cairo time`;
    pages.forEach((page, index) => {
      this.page = page;
      this.y = 24;
      this.text(made, this.left, { size: 8, color: MUTED });
      this.text(`${index + 1} of ${pages.length}`, this.right, { size: 8, color: MUTED, align: "end" });
    });
    return this.file.save();
  }
}

export async function toPdf({ title, notes, columns, rows, figures, chart }: Sheet): Promise<Uint8Array> {
  const pdf = await Pdf.start(title, notes, { landscape: true });
  if (figures?.length) pdf.figures(figures);
  if (chart?.bars.length) pdf.bars(chart);
  await pdf.table(columns, rows);
  return pdf.finish();
}
