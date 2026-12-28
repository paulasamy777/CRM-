"use client";

import { useState, type KeyboardEvent, type PointerEvent } from "react";

const MIN = 80;
const MAX = 640;
const STEP = 16;
type Widths = Record<string, number>;

const clamp = (width: number) => Math.round(Math.min(MAX, Math.max(MIN, width)));

/** The real widths on screen. Until someone resizes, columns share the free space of the page. */
function measure(handle: HTMLElement): Widths {
  const headers = handle.closest("tr")!.querySelectorAll<HTMLElement>("th[data-column]");
  return Object.fromEntries([...headers].map((header) => [header.dataset.column!, Math.round(header.getBoundingClientRect().width)]));
}

/** Follows the pointer while dragging, and saves once at the end. */
export function useColumnResize(saved: Widths, save: (widths: Widths) => void) {
  const [draft, setDraft] = useState<Widths | null>(null);

  const onPointerDown = (event: PointerEvent<HTMLElement>, column: string) => {
    if (event.button !== 0) return;
    event.preventDefault();
    const handle = event.currentTarget;
    const start = event.clientX;
    const before = { ...saved, ...measure(handle) };
    let latest = before;
    const move = (next: globalThis.PointerEvent) => {
      latest = { ...before, [column]: clamp(before[column] + next.clientX - start) };
      setDraft(latest);
    };
    const end = () => {
      handle.removeEventListener("pointermove", move);
      handle.removeEventListener("pointerup", end);
      handle.removeEventListener("pointercancel", end);
      setDraft(null);
      if (latest !== before) save(latest);
    };
    handle.setPointerCapture(event.pointerId);
    handle.addEventListener("pointermove", move);
    handle.addEventListener("pointerup", end);
    handle.addEventListener("pointercancel", end);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLElement>, column: string) => {
    const by = event.key === "ArrowRight" ? STEP : event.key === "ArrowLeft" ? -STEP : 0;
    if (!by) return;
    event.preventDefault();
    const before = { ...saved, ...measure(event.currentTarget) };
    save({ ...before, [column]: clamp(before[column] + by) });
  };

  return { widths: draft ?? saved, onPointerDown, onKeyDown };
}
export type ColumnResize = ReturnType<typeof useColumnResize>;

/** Sits on the right edge of a header. Drag it, or focus it and use the arrow keys. */
export function ResizeHandle({ label, column, size, resize }: { label: string; column: string; size: number; resize: ColumnResize }) {
  return (
    <span
      role="separator"
      tabIndex={0}
      aria-orientation="vertical"
      aria-label={`Width of ${label}`}
      aria-valuemin={MIN}
      aria-valuemax={MAX}
      aria-valuenow={resize.widths[column] ?? size}
      onPointerDown={(event) => resize.onPointerDown(event, column)}
      onKeyDown={(event) => resize.onKeyDown(event, column)}
      className="absolute inset-y-2 right-0 hidden w-2 cursor-col-resize touch-none rounded-sm hover:bg-input-line focus-visible:bg-input-line lg:block pointer-coarse:hidden"
    />
  );
}
