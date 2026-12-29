"use client";

import { Send } from "lucide-react";
import { CopyButton } from "@/components/CopyButton";
import { StatusChip } from "@/components/status/StatusChip";
import { Button, ButtonLink, Card, CardHeader } from "@/components/ui";
import type { BookingDetail } from "@/lib/api/schemas/booking";
import { useCan } from "@/lib/auth/Can";
import { formatDateTime } from "@/lib/dates";
import { routes } from "@/lib/routes";

export function DocumentsCard({ booking, onRemind }: { booking: BookingDetail; onRemind?: () => void }) {
  const { document, slip, permission } = booking;
  const canReview = useCan("documents.review");
  const type = document.type === "passport" ? "Passport" : "National ID";
  return (
    <Card>
      <CardHeader title="Documents and permission slip" />
      <ul className="divide-y divide-line">
        <li className="flex flex-wrap items-start gap-x-4 gap-y-3 px-4 py-4 sm:px-5">
          <div className="min-w-0 flex-1 basis-56">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <h3 className="font-medium">{document.status === "not_required" || document.status === "missing" ? "ID" : type}</h3>
              <StatusChip kind="document" status={document.status} />
            </div>
            {document.status === "not_required" ? <p className="text-sm text-muted">This trip does not ask for an ID.</p> : null}
            {document.rejectionReason ? <p className="text-sm break-words">{document.rejectionReason}</p> : null}
            <p className="text-sm text-muted">
              {[document.submittedAt && `Sent ${formatDateTime(document.submittedAt)}`, document.status !== "approved" && document.deadline && `Deadline ${formatDateTime(document.deadline)}`].filter(Boolean).join(" · ")}
            </p>
          </div>
          {canReview && document.submittedAt ? (
            <ButtonLink size="sm" href={routes.document(document.id)} prefetch={false}>
              Open the ID
            </ButtonLink>
          ) : null}
          {onRemind ? (
            <Button size="sm" icon={<Send />} onClick={onRemind}>
              Remind
            </Button>
          ) : null}
        </li>
        <li className="flex flex-wrap items-start gap-x-4 gap-y-3 px-4 py-4 sm:px-5">
          <div className="min-w-0 flex-1 basis-56">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <h3 className="font-medium">Permission slip</h3>
              <StatusChip kind="permission" status={permission} />
            </div>
            <p className="text-sm text-muted">
              {slip.signedBy && slip.signedAt ? `Signed by ${slip.signedBy}, ${formatDateTime(slip.signedAt)}` : "Nobody has signed yet"}
              {slip.termsVersion ? ` · terms version ${slip.termsVersion}` : ""}
            </p>
            {permission === "awaiting_guardian" ? <p className="text-sm">The guardian signs from this link. The family can pay after that.</p> : null}
          </div>
          {slip.guardianLink ? <CopyButton text={slip.guardianLink} label="Copy guardian link" /> : null}
        </li>
      </ul>
    </Card>
  );
}
