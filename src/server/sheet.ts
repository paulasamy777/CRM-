/** Piastres for "egp", a day such as "2027-03-12" for "date". */
export type Cell = string | number | null;

export interface Column {
  label: string;
  kind: "text" | "egp" | "count" | "date";
  /** In characters, for Excel. A PDF looks at the text itself. */
  width: number;
  /** Added up under the table. */
  total?: boolean;
}

/** One table, written once and made into Excel or PDF. So the two never disagree. */
export interface Sheet {
  /** The name of the tab. */
  name: string;
  title: string;
  /** What is in it: the dates, the filters, how many. */
  notes: string[];
  columns: Column[];
  rows: Cell[][];
  /** Big numbers above the table. PDF only. */
  figures?: { label: string; value: string }[];
  /** Bars above the table. PDF only. */
  chart?: { title: string; bars: { label: string; value: number; text: string }[] };
}
