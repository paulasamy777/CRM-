"use client";

import { Menu as MenuIcon } from "lucide-react";
import { useState } from "react";
import { IconButton, Sheet } from "@/components/ui";
import { Brand, NavList, SidebarFooter } from "./Sidebar";

/** Below 1024px: a bar with the menu, which opens the same navigation in a drawer. */
export function MobileBar() {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  return (
    <header className="sticky top-0 z-30 flex h-14 items-center gap-1 border-b border-line bg-panel px-2 lg:hidden">
      <IconButton label="Open menu" onClick={() => setOpen(true)} className="size-11 [&_svg]:size-5">
        <MenuIcon />
      </IconButton>
      <div className="min-w-0 flex-1">
        <Brand compact />
      </div>
      <Sheet side="left" open={open} onOpenChange={setOpen} title="Menu" footer={<SidebarFooter />} className="bg-panel">
        <NavList onNavigate={close} />
      </Sheet>
    </header>
  );
}
