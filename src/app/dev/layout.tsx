import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { USE_MOCK } from "@/lib/env";

/** Component gallery for developers. It does not exist outside mock mode. */
export default function DevLayout({ children }: { children: ReactNode }) {
  if (!USE_MOCK) notFound();
  return <main className="mx-auto max-w-5xl px-4 py-8 sm:px-8">{children}</main>;
}
