import Link from "next/link";
import type { ReactNode } from "react";

/** The usual main cell: a link to the record and one quiet line under it. */
export function NameCell({ href, title, detail }: { href?: string; title: ReactNode; detail?: ReactNode }) {
  return (
    <span className="block min-w-0 leading-snug">
      {href ? (
        <Link href={href} prefetch={false} className="block truncate font-medium hover:underline">
          {title}
        </Link>
      ) : (
        <span className="block truncate font-medium">{title}</span>
      )}
      {detail ? <span className="block truncate text-sm text-muted">{detail}</span> : null}
    </span>
  );
}
