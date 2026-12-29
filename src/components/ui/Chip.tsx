import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

import type { Tone } from "@/lib/statuses";

export type { Tone };

const tones: Record<Tone, string> = {
  success: "border-success-line bg-success-bg text-success",
  warning: "border-warning-line bg-warning-bg text-warning",
  danger: "border-danger-line bg-danger-bg text-danger",
  neutral: "border-neutral-line bg-neutral-bg text-neutral",
};

/** Always has a text label. Color alone never carries the meaning. */
export function Chip({ tone = "neutral", children, className }: { tone?: Tone; children: ReactNode; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex h-6 max-w-full items-center gap-1 rounded-chip border px-2 text-[13px] font-medium whitespace-nowrap",
        tones[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}
