import { headers } from "next/headers";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { CommandMenuProvider } from "@/components/shell/CommandMenu";
import { MobileBar } from "@/components/shell/MobileBar";
import { Sidebar } from "@/components/shell/Sidebar";
import { PATH_HEADER, signInHref } from "@/lib/auth/next";
import { getStaffSession } from "@/lib/auth/session";
import { SessionProvider } from "@/lib/auth/SessionProvider";

export default async function DashboardLayout({ children }: { children: ReactNode }) {
  const session = await getStaffSession();
  if (!session) redirect(signInHref((await headers()).get(PATH_HEADER)));
  return (
    <SessionProvider session={session}>
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-control focus:bg-strong focus:px-4 focus:py-2 focus:text-on-strong"
      >
        Skip to content
      </a>
      <CommandMenuProvider>
        <MobileBar />
        <div className="flex min-h-dvh max-lg:min-h-[calc(100dvh-3.5rem)]">
          <Sidebar />
          <main id="main" tabIndex={-1} className="min-w-0 flex-1 outline-none">
            {children}
          </main>
        </div>
      </CommandMenuProvider>
    </SessionProvider>
  );
}
