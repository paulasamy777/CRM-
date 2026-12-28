import { CircleAlert, Lock, SearchX } from "lucide-react";
import type { ReactNode } from "react";
import { Button, ButtonLink } from "@/components/ui/Button";
import { cn } from "@/lib/cn";
import { getErrorMessage, isApiError } from "@/lib/api/errors";

export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden="true" className={cn("animate-pulse rounded-lg bg-subtle", className)} />;
}

/** Says "Loading" once to screen readers, whatever the shapes inside look like. */
export function Loading({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div role="status" className={className}>
      <span className="sr-only">Loading</span>
      {children}
    </div>
  );
}

export function SkeletonRows({ rows = 8 }: { rows?: number }) {
  return (
    <Loading className="flex flex-col divide-y divide-line border-y border-line">
      {Array.from({ length: rows }, (_, index) => (
        <div key={index} className="flex items-center gap-6 py-4">
          <div className="flex-1 space-y-2">
            <Skeleton className="h-4 w-2/5 max-w-48" />
            <Skeleton className="h-3 w-3/5 max-w-64" />
          </div>
          <Skeleton className="h-6 w-20" />
          <Skeleton className="hidden h-4 w-24 sm:block" />
        </div>
      ))}
    </Loading>
  );
}

interface StateProps {
  title: string;
  description?: ReactNode;
  icon?: ReactNode;
  action?: ReactNode;
  className?: string;
}

export function EmptyState({ title, description, icon, action, className }: StateProps) {
  return (
    <div className={cn("flex flex-col items-center gap-2 px-4 py-14 text-center", className)}>
      {icon ? <div className="mb-1 text-muted [&_svg]:size-7">{icon}</div> : null}
      <h2>{title}</h2>
      {description ? <p className="max-w-sm text-muted">{description}</p> : null}
      {action ? <div className="mt-3 flex flex-wrap justify-center gap-2">{action}</div> : null}
    </div>
  );
}

export function NoAccess({ action }: { action?: ReactNode }) {
  return (
    <EmptyState
      icon={<Lock />}
      title="You do not have access to this"
      description="Ask an admin if you need it for your work."
      action={action}
    />
  );
}

/**
 * For anything that failed to load. A 403 and a 404 are not failures to retry,
 * so they get their own message (design 6.3).
 */
export function ErrorState({
  error,
  onRetry,
  what = "this page",
  backHref,
  backLabel = "Go back",
}: {
  error: unknown;
  onRetry?: () => void;
  /** Used in "We could not find this booking". */
  what?: string;
  backHref?: string;
  backLabel?: string;
}) {
  const back = backHref ? <ButtonLink href={backHref}>{backLabel}</ButtonLink> : null;
  if (isApiError(error) && error.status === 403) return <NoAccess action={back} />;
  if (isApiError(error) && error.status === 404) {
    return (
      <EmptyState icon={<SearchX />} title={`We could not find ${what}`} description="It may have been removed, or the link is wrong." action={back} />
    );
  }
  return (
    <div role="alert">
      <EmptyState
        icon={<CircleAlert className="text-danger" />}
        title={`We could not load ${what}`}
        description={getErrorMessage(error)}
        action={onRetry ? <Button onClick={onRetry}>Try again</Button> : back}
      />
    </div>
  );
}
