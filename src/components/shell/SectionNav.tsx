"use client";

import { ChevronDown } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { Button, Menu, MenuItem } from "@/components/ui";
import { leave } from "@/lib/leave";
import { PageBody, PageHeader } from "./PageHeader";

/** One title with its sections beside it. Under 1024 px the sections become a menu. */
export function SectionPage({ title, label, sections, children }: { title: string; label: string; sections: readonly { href: string; label: string }[]; children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const active = sections.find((section) => section.href === pathname);
  return (
    <>
      <PageHeader title={title} />
      <PageBody>
        <div className="grid items-start gap-x-10 gap-y-5 lg:grid-cols-[13rem_minmax(0,1fr)]">
          <div className="lg:hidden">
            <Menu
              align="start"
              trigger={
                <Button className="w-full justify-between sm:w-72">
                  {active?.label ?? label}
                  <ChevronDown aria-hidden="true" />
                </Button>
              }
            >
              {sections.map((section) => (
                <MenuItem key={section.href} onSelect={() => leave(() => router.push(section.href))}>
                  {section.label}
                </MenuItem>
              ))}
            </Menu>
          </div>
          <nav aria-label={label} className="sticky top-6 max-lg:hidden">
            <ul className="flex flex-col gap-1">
              {sections.map((section) => (
                <li key={section.href}>
                  <Link href={section.href} aria-current={section === active ? "page" : undefined} className="flex min-h-10 items-center rounded-control px-3 text-muted hover:bg-panel aria-[current=page]:bg-subtle aria-[current=page]:font-medium aria-[current=page]:text-text">
                    {section.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
          <div className="min-w-0">{children}</div>
        </div>
      </PageBody>
    </>
  );
}
