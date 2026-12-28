"use client";

import { CircleAlert, CircleCheck } from "lucide-react";
import { Toaster as Sonner } from "sonner";

export { toast } from "sonner";

/** One per app. Messages are announced through a live region (design 12.2). */
export function Toaster() {
  return (
    <Sonner
      // At the top, so a message never covers the action bar at the bottom.
      position="top-center"
      icons={{
        success: <CircleCheck className="size-5 text-success" />,
        error: <CircleAlert className="size-5 text-danger" />,
      }}
      toastOptions={{
        unstyled: true,
        classNames: {
          toast:
            "flex w-full items-center gap-3 rounded-card border border-line bg-canvas px-4 py-3 text-[15px] text-text shadow-float sm:w-[356px]",
          description: "text-sm text-muted",
          actionButton: "ml-auto shrink-0 rounded-control border border-line px-3 py-1.5 text-sm font-medium hover:bg-subtle",
        },
      }}
    />
  );
}
