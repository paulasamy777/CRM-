import { Chip } from "@/components/ui/Chip";
import { getStatus, type StatusKind, type StatusOf } from "@/lib/statuses";

/** `quiet` is for dense tables: a settled value becomes plain text. */
export function StatusChip<K extends StatusKind>({ kind, status, quiet = false }: { kind: K; status: StatusOf<K>; quiet?: boolean }) {
  const { label, tone, settled } = getStatus(kind, status);
  if (quiet && settled) return <span className="text-muted">{label}</span>;
  return <Chip tone={tone}>{label}</Chip>;
}
