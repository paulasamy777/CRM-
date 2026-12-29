"use client";

import { X } from "lucide-react";
import { Dialog as DialogPrimitive } from "radix-ui";
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import { IconButton } from "./Button";

interface PanelProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  hideTitle?: boolean;
  description?: ReactNode;
  children: ReactNode;
  /** Stays in view under the scrolling content. */
  footer?: ReactNode;
  className?: string;
}

const overlay = "fixed inset-0 z-50 bg-overlay animate-[fade-in_150ms_ease-out]";

function PanelBody({ title, hideTitle, description, children, footer }: Pick<PanelProps, "title" | "hideTitle" | "description" | "children" | "footer">) {
  return (
    <>
      <div className={cn("flex items-start justify-between gap-4 px-5 pt-5 pb-3", hideTitle && "sr-only")}>
        <div className="min-w-0">
          <DialogPrimitive.Title className="text-[19px]">{title}</DialogPrimitive.Title>
          {description ? (
            <DialogPrimitive.Description className="mt-1 text-sm text-muted">{description}</DialogPrimitive.Description>
          ) : null}
        </div>
        {hideTitle ? null : (
          <DialogPrimitive.Close asChild>
            <IconButton label="Close" className="-mt-1.5 -mr-2 text-muted">
              <X />
            </IconButton>
          </DialogPrimitive.Close>
        )}
      </div>
      {/* tabIndex lets keyboard users scroll long content that has no controls. */}
      <div tabIndex={0} className="-outline-offset-2 min-h-0 flex-1 overflow-y-auto px-5 pt-1 pb-5">
        {children}
      </div>
      {footer ? (
        <div className="flex flex-col-reverse gap-2 border-t border-line px-5 py-4 sm:flex-row sm:justify-end">{footer}</div>
      ) : null}
    </>
  );
}

const widths = { sm: "sm:max-w-sm", md: "sm:max-w-lg", lg: "sm:max-w-3xl" };

/** Centered on wide screens, full height on phones (design 12.1). Radix traps focus and returns it on close. */
export function Dialog({
  open,
  onOpenChange,
  size = "md",
  className,
  description,
  keepOpen,
  ...body
}: PanelProps & { size?: keyof typeof widths; /** Ignores a click outside and Escape, for a form that is half filled in. */ keepOpen?: boolean }) {
  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className={overlay} />
        <DialogPrimitive.Content
          {...(description ? {} : { "aria-describedby": undefined })}
          onInteractOutside={(event) => keepOpen && event.preventDefault()}
          onEscapeKeyDown={(event) => keepOpen && event.preventDefault()}
          className={cn(
            "fixed inset-0 z-50 flex flex-col bg-canvas focus:outline-none",
            "animate-[slide-in-bottom_200ms_ease-out] sm:animate-[pop-in_150ms_ease-out]",
            "sm:inset-auto sm:top-[10dvh] sm:left-1/2 sm:max-h-[80dvh] sm:w-[calc(100vw-3rem)] sm:-ml-0 sm:-translate-x-1/2 sm:rounded-dialog sm:border sm:border-line sm:shadow-float",
            widths[size],
            className,
          )}
        >
          <PanelBody description={description} {...body} />
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

const sides = {
  left: "inset-y-0 left-0 w-[min(20rem,calc(100vw-2.5rem))] border-r animate-[slide-in-left_200ms_ease-out]",
  right: "inset-y-0 right-0 w-full max-w-md border-l animate-[slide-in-right_200ms_ease-out]",
  bottom: "inset-x-0 bottom-0 max-h-[85dvh] rounded-t-dialog border-t animate-[slide-in-bottom_200ms_ease-out]",
};

export function Sheet({ open, onOpenChange, side = "right", className, description, ...body }: PanelProps & { side?: keyof typeof sides }) {
  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className={overlay} />
        <DialogPrimitive.Content
          {...(description ? {} : { "aria-describedby": undefined })}
          className={cn("fixed z-50 flex flex-col border-line bg-canvas shadow-float focus:outline-none", sides[side], className)}
        >
          <PanelBody description={description} {...body} />
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
