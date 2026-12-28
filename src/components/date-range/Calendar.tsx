"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useState } from "react";
import { DayPicker } from "react-day-picker";
import { cairoDate, formatDate, type IsoDate } from "@/lib/dates";
import type { DateSpan } from "@/lib/range";
import { cn } from "@/lib/cn";

// The calendar works with local Date objects. Only the year, month and day are used, never a time.
const toDate = (date: IsoDate) => new Date(Number(date.slice(0, 4)), Number(date.slice(5, 7)) - 1, Number(date.slice(8)));
const toIso = (date: Date): IsoDate => [date.getFullYear(), date.getMonth() + 1, date.getDate()].map((part) => String(part).padStart(2, "0")).join("-");

const arrow = "flex size-9 items-center justify-center rounded-lg hover:bg-subtle pointer-coarse:size-11 [&_svg]:size-4";

/** First tap is one end, second tap is the other, in either order. */
export default function Calendar({ value, onChange }: { value: DateSpan | null; onChange: (span: DateSpan) => void }) {
  const [start, setStart] = useState<IsoDate | null>(null);
  const shown = start ? { from: start, to: start } : value;
  const today = cairoDate();
  return (
    <div>
      <DayPicker
        mode="range"
        weekStartsOn={0}
        today={toDate(today)}
        defaultMonth={toDate(shown?.to ?? today)}
        selected={shown ? { from: toDate(shown.from), to: toDate(shown.to) } : undefined}
        onSelect={() => {}}
        onDayClick={(clicked) => {
          const day = toIso(clicked);
          if (!start) return setStart(day);
          setStart(null);
          onChange(day < start ? { from: day, to: start } : { from: start, to: day });
        }}
        labels={{ labelDayButton: (day) => formatDate(toIso(day)) }}
        components={{ Chevron: ({ orientation }) => (orientation === "left" ? <ChevronLeft aria-hidden="true" /> : <ChevronRight aria-hidden="true" />) }}
        classNames={{
          root: "relative w-full",
          months: "w-full",
          month_caption: "flex h-9 items-center justify-center text-sm font-medium pointer-coarse:h-11",
          nav: "absolute inset-x-0 top-0 z-1 flex justify-between",
          button_previous: arrow,
          button_next: arrow,
          month_grid: "mt-1 w-full table-fixed border-collapse",
          weekday: "h-8 text-xs font-normal text-muted",
          day: "p-0 text-center",
          day_button: "h-9 w-full rounded-full text-sm tabular-nums hover:bg-subtle pointer-coarse:h-11",
          today: "font-semibold underline underline-offset-4",
          hidden: "invisible",
          range_middle: "bg-subtle",
          range_start: "rounded-l-full bg-subtle [&_button]:bg-strong [&_button]:text-on-strong [&_button]:hover:bg-strong-hover",
          range_end: "rounded-r-full bg-subtle [&_button]:bg-strong [&_button]:text-on-strong [&_button]:hover:bg-strong-hover",
        }}
      />
      <p aria-live="polite" className={cn("mt-1 text-center text-sm text-muted", !start && "invisible")}>
        Now pick the other end
      </p>
    </div>
  );
}
