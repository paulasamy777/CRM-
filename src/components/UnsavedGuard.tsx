"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ConfirmDialog } from "@/components/ui";
import { setLeaveGuard } from "@/lib/leave";

/** Asks before links, shortcuts, refresh or closing the tab throw away changes (design 9.5). */
export function UnsavedGuard({ when }: { when: boolean }) {
  const router = useRouter();
  const [go, setGo] = useState<(() => void) | null>(null);

  useEffect(() => {
    if (!when) return;
    const onUnload = (event: BeforeUnloadEvent) => event.preventDefault();
    const onClick = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      const link = (event.target as Element).closest?.("a[href]") as HTMLAnchorElement | null;
      if (!link || link.target === "_blank" || link.origin !== window.location.origin || link.hasAttribute("download")) return;
      event.preventDefault();
      event.stopPropagation();
      const href = link.pathname + link.search + link.hash;
      setGo(() => () => router.push(href));
    };
    window.addEventListener("beforeunload", onUnload);
    // In the capture phase, so it runs before the link's own handler.
    document.addEventListener("click", onClick, true);
    setLeaveGuard((next) => setGo(() => next));
    return () => {
      window.removeEventListener("beforeunload", onUnload);
      document.removeEventListener("click", onClick, true);
      setLeaveGuard(null);
    };
  }, [when, router]);

  return (
    <ConfirmDialog
      open={go !== null}
      onOpenChange={(open) => !open && setGo(null)}
      title="Leave without saving?"
      description="Your changes on this page are not saved yet."
      confirmLabel="Leave"
      cancelLabel="Stay"
      danger
      onConfirm={() => {
        go?.();
        setGo(null);
      }}
    />
  );
}
