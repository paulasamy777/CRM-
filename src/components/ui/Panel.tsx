"use client";

import { cloneElement, useState, type ReactElement, type ReactNode } from "react";
import { useMediaQuery } from "@/lib/useMediaQuery";
import { Sheet } from "./Dialog";
import { Popover } from "./Popover";

/** A popover on wide screens and a bottom sheet on phones (design 12.1). */
export function Panel({
  trigger,
  title,
  children,
  align,
  className,
}: {
  trigger: ReactElement<{ onClick?: () => void; "aria-haspopup"?: "dialog" }>;
  title: string;
  children: ReactNode | ((close: () => void) => ReactNode);
  align?: "start" | "center" | "end";
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const isPhone = useMediaQuery("(max-width: 639px)");
  const content = typeof children === "function" ? children(() => setOpen(false)) : children;
  if (isPhone) {
    return (
      <>
        {cloneElement(trigger, { onClick: () => setOpen(true), "aria-haspopup": "dialog" })}
        <Sheet side="bottom" open={open} onOpenChange={setOpen} title={title}>
          {content}
        </Sheet>
      </>
    );
  }
  return (
    <Popover label={title} open={open} onOpenChange={setOpen} trigger={trigger} align={align} className={className}>
      {content}
    </Popover>
  );
}
