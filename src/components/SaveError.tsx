import { Button } from "@/components/ui";
import { getErrorMessage, isApiError } from "@/lib/api";

/** Why a save failed. After a conflict it offers the latest version, and never overwrites it (design 6.5). */
export function SaveError({ error, onReload }: { error: unknown; onReload?: () => void }) {
  if (!error) return null;
  const isConflict = isApiError(error) && error.status === 409;
  return (
    <div role="alert" className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-danger">
      <span className="min-w-0 flex-1 basis-48">{getErrorMessage(error)}</span>
      {isConflict && onReload ? (
        <Button size="sm" onClick={onReload}>
          Load the latest
        </Button>
      ) : null}
    </div>
  );
}
