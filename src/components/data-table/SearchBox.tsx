"use client";

import { Search, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { IconButton } from "@/components/ui";

const WAIT = 300;

/** Searches 300 ms after the last key. Follows the URL when Back or Clear changes it. */
export function SearchBox({ value, onChange, label }: { value: string; onChange: (value: string) => void; label: string }) {
  const [text, setText] = useState(value);
  const [seen, setSeen] = useState(value);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  if (value !== seen) {
    setSeen(value);
    if (value !== text.trim()) setText(value);
  }
  const change = (next: string, wait: number) => {
    setText(next);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => onChange(next.trim()), wait);
  };
  return (
    <div className="relative min-w-40 flex-1 max-sm:basis-full sm:max-w-64 min-[1400px]:w-48 min-[1400px]:flex-none">
      <Search aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" />
      <input
        type="search"
        aria-label={label}
        placeholder={label}
        value={text}
        onChange={(event) => change(event.target.value, WAIT)}
        className="h-10 w-full min-w-0 truncate rounded-control border border-line bg-canvas pr-9 pl-9 text-base placeholder:text-muted hover:border-input-line pointer-coarse:h-11 [&::-webkit-search-cancel-button]:hidden"
      />
      {text ? (
        <IconButton label="Clear search" onClick={() => change("", 0)} className="absolute top-1/2 right-0.5 size-9 -translate-y-1/2 text-muted pointer-coarse:size-11">
          <X />
        </IconButton>
      ) : null}
    </div>
  );
}
