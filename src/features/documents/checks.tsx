import { Check } from "lucide-react";
import { Chip } from "@/components/ui";
import type { DocumentChecks, DocumentRow } from "@/lib/api/schemas/document";

export const typeName = (type: DocumentRow["type"]) => (type === "passport" ? "Passport" : "National ID");
export const allMatch = (checks: DocumentChecks | null) => checks !== null && Object.values(checks).every(Boolean);

/** The first thing that is wrong, in words. */
export function CheckResult({ checks }: { checks: DocumentChecks | null }) {
  if (!checks) return <span className="text-muted">Check by hand</span>;
  if (allMatch(checks)) {
    return (
      <span className="inline-flex items-center gap-2 text-success">
        <Check aria-hidden="true" className="size-4" />
        Name and birth date match
      </span>
    );
  }
  return <Chip tone="warning">{!checks.readable ? "Hard to read" : !checks.name ? "Name differs" : "Birth date differs"}</Chip>;
}
