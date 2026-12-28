"use client";

import Link from "next/link";
import { ToggleGroup } from "radix-ui";
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

/** Two or three short choices, such as "Mine / Everyone". */
export function Segmented<T extends string>({
  label,
  value,
  onValueChange,
  options,
  className,
}: {
  label: string;
  value: T;
  onValueChange: (value: T) => void;
  options: readonly { value: T; label: string; icon?: ReactNode; hideLabel?: boolean }[];
  className?: string;
}) {
  return (
    <ToggleGroup.Root
      type="single"
      aria-label={label}
      value={value}
      onValueChange={(next) => next && onValueChange(next as T)}
      className={cn("inline-flex shrink-0 rounded-full bg-subtle p-1", className)}
    >
      {options.map((option) => (
        <ToggleGroup.Item
          key={option.value}
          value={option.value}
          aria-label={option.hideLabel ? option.label : undefined}
          className="inline-flex h-8 items-center justify-center gap-1.5 rounded-full px-3.5 text-sm text-muted transition-colors duration-150 hover:text-text data-[state=on]:bg-canvas data-[state=on]:font-medium data-[state=on]:text-text data-[state=on]:shadow-sm pointer-coarse:h-10 [&_svg]:size-4"
        >
          {option.icon}
          {option.hideLabel ? null : option.label}
        </ToggleGroup.Item>
      ))}
    </ToggleGroup.Root>
  );
}

export interface TabLink {
  key: string;
  label: string;
  href: string;
  count?: number;
}

/** Tabs that change the URL, so Back, refresh and shared links all work. They scroll inside their own row. */
export function TabLinks({ label, tabs, active, className }: { label: string; tabs: readonly TabLink[]; active: string; className?: string }) {
  return (
    <nav aria-label={label} className={cn("min-w-0 overflow-x-auto [scrollbar-width:none]", className)}>
      <ul className="flex w-max gap-1">
        {tabs.map((tab) => (
          <li key={tab.key}>
            <Link
              href={tab.href}
              scroll={false}
              aria-current={tab.key === active ? "page" : undefined}
              className="-outline-offset-2 flex h-11 items-center border-b-2 border-transparent px-3 text-sm whitespace-nowrap text-muted transition-colors duration-150 hover:text-text aria-[current=page]:border-strong aria-[current=page]:font-medium aria-[current=page]:text-text"
            >
              {tab.label}
              {tab.count === undefined ? null : <span className="tabular-nums">&nbsp;· {tab.count}</span>}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
