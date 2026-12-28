import { ChevronLeft } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

/** The top of every page: one title and at most one primary action. */
export function PageHeader({
  title,
  description,
  badge,
  actions,
  back,
}: {
  title: ReactNode;
  description?: ReactNode;
  /** A status chip or the date filter chip, next to the title. */
  badge?: ReactNode;
  actions?: ReactNode;
  back?: { href: string; label: string };
}) {
  return (
    <header className="px-4 pt-6 pb-4 sm:px-6 lg:px-10 lg:pt-8">
      {back ? (
        <Link href={back.href} className="-ml-1 mb-2 inline-flex min-h-8 items-center gap-1 rounded-lg pr-2 text-sm text-muted hover:text-text pointer-coarse:min-h-11">
          <ChevronLeft aria-hidden="true" className="size-4" />
          {back.label}
        </Link>
      ) : null}
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
            <h1 className="min-w-0 break-words">{title}</h1>
            {badge}
          </div>
          {description ? <div className="mt-1 text-muted">{description}</div> : null}
        </div>
        {actions ? <div className="flex flex-wrap gap-2">{actions}</div> : null}
      </div>
    </header>
  );
}

/** Same side padding as the header. */
export function PageBody({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`px-4 pb-16 sm:px-6 lg:px-10 ${className}`}>{children}</div>;
}
