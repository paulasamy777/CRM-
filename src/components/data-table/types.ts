import type { ReactNode } from "react";
import type { CellEdit } from "./EditableCell";

export interface DataColumn<T> {
  id: string;
  header: string;
  cell: (row: T) => ReactNode;
  /** The field name the API sorts by. Leave it out when the API cannot sort this column. */
  sort?: string;
  /** Starting width in pixels. */
  size?: number;
  align?: "end";
  /** Lets people change the value in place. Only for facts, never for money received or status. */
  edit?: CellEdit<T>;
  /** The main column: always on, always first, and fixed while a phone scrolls the table sideways. */
  locked?: boolean;
  /** Off until someone turns it on in Columns. */
  hidden?: boolean;
}

export interface FilterOption {
  value: string;
  label: string;
}

export interface FilterSpec {
  key: string;
  label: string;
  options: readonly FilterOption[];
  /** Set from another control, such as the trip picker, so it is not listed in the Filter panel. */
  external?: boolean;
}

export interface ViewSpec {
  /** "" is the first view, which needs nothing in the URL. */
  key: string;
  label: string;
}
