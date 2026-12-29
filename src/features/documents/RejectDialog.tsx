"use client";

import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { Checkbox, ReasonDialog } from "@/components/ui";
import { api, getErrorMessage } from "@/lib/api";
import type { DocumentDetail, Side } from "@/lib/api/schemas/document";

const REASONS = [
  "The photo is blurry. Please take it again in good light.",
  "Part of the card is cut off. Please show all four corners.",
  "The name does not match the booking.",
  "The birth date does not match the booking.",
  "The document has expired.",
];

export function RejectDialog({ document, onClose, onRejected }: { document: DocumentDetail; onClose: () => void; onRejected: () => void }) {
  const isPassport = document.type === "passport";
  const [sides, setSides] = useState<Side[]>(isPassport ? ["front"] : []);
  const [checked, setChecked] = useState(false);
  const reject = useMutation({
    mutationFn: (reason: string) => api.documents.reject(document.id, { version: document.version, reason, sides }),
    onSuccess: () => {
      onClose();
      onRejected();
    },
  });
  return (
    <ReasonDialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={`Reject ${document.traveller.name}'s ID`}
      description={isPassport ? "The family takes the photo again." : "The family takes only the sides you pick again."}
      suggestions={REASONS}
      hint="The family gets this text on WhatsApp."
      confirmLabel="Reject"
      danger
      pending={reject.isPending}
      error={reject.isError ? getErrorMessage(reject.error) : undefined}
      onConfirm={(reason) => {
        setChecked(true);
        if (sides.length) reject.mutate(reason);
      }}
    >
      {isPassport ? null : (
        <fieldset>
          <legend className="mb-2 text-sm font-medium">Which side is wrong?</legend>
          <div className="flex gap-6">
            {(["front", "back"] as const).map((side) => (
              <Checkbox
                key={side}
                label={side === "front" ? "Front" : "Back"}
                checked={sides.includes(side)}
                onCheckedChange={(on) => setSides(on ? [...sides, side] : sides.filter((item) => item !== side))}
              />
            ))}
          </div>
          {checked && sides.length === 0 ? (
            <p role="alert" className="mt-2 text-sm text-danger">
              Pick at least one side
            </p>
          ) : null}
        </fieldset>
      )}
    </ReasonDialog>
  );
}
