"use client";

import { Menu as MenuIcon, Search } from "lucide-react";
import { useState } from "react";
import { GlobalDateFilter } from "@/components/date-range";
import { IconButton, Sheet } from "@/components/ui";
import { useCommandMenu } from "./CommandMenu";
import { Brand, NavList, SidebarFooter } from "./Sidebar";

/** Below 1024px: a bar with the menu, which opens the same navigation in a drawer. */
export function MobileBar() {
  const [open, setOpen] = useState(false);
  const search = useCommandMenu();
  const close = () => setOpen(false);
  return (
    <header className="sticky top-0 z-30 flex h-14 items-center gap-1 border-b border-line bg-panel px-2 lg:hidden">
      <IconButton label="Open menu" onClick={() => setOpen(true)} className="size-11 [&_svg]:size-5">
        <MenuIcon />
      </IconButton>
      <div className="min-w-0 flex-1">
        <Brand compact />
      </div>
      <IconButton label="Search or jump to" onClick={search} className="size-11 [&_svg]:size-5">
        <Search />
      </IconButton>
      <Sheet side="left" open={open} onOpenChange={setOpen} title="Menu" footer={<SidebarFooter />} className="bg-panel">
        <div className="mb-4">
          <GlobalDateFilter />
        </div>
        <NavList onNavigate={close} />
      </Sheet>
    </header>
  );
}
