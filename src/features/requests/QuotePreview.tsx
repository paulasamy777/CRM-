"use client";

import { Send } from "lucide-react";
import { DetailList } from "@/components/DetailList";
import { SaveError } from "@/components/SaveError";
import { Button, Dialog } from "@/components/ui";
import type { QuoteInput, RequestDetail } from "@/lib/api/schemas/request";
import { formatDate } from "@/lib/dates";
import { formatEgp } from "@/lib/money";
import { describePlan } from "./plan";
import { formatMonth, tripLength } from "@/lib/requestText";

/** What the school will see. Nothing is sent without passing here. */
export function QuotePreview({ request, quote, sending, error, onClose, onSend }: { request: RequestDetail; quote: QuoteInput; sending: boolean; error: unknown; onClose: () => void; onSend: () => void }) {
  const { contact } = request;
  const channels = [contact.phone && "WhatsApp", contact.email && "email"].filter(Boolean).join(" and ");
  return (
    <Dialog
      open
      size="lg"
      onOpenChange={(open) => !open && !sending && onClose()}
      title="What the school will see"
      description={`Sending gives ${contact.name} a link by ${channels}, to approve or ask for changes.`}
      footer={
        <>
          <div className="min-w-0 flex-1 self-center">
            <SaveError error={error} />
          </div>
          <Button disabled={sending} onClick={onClose}>
            Back to the quote
          </Button>
          <Button variant="primary" icon={<Send />} loading={sending} onClick={onSend}>
            Send to {contact.name.split(" ")[0]}
          </Button>
        </>
      }
    >
      <article className="rounded-card border border-line p-5 sm:p-6">
        <p className="text-sm text-muted">Quote for {request.schoolName}</p>
        <h3 className="mt-1 text-2xl font-semibold tracking-tight">{request.destination}</h3>
        <p className="text-muted">
          {formatMonth(request.month)} · {tripLength(quote.days.length)}
        </p>
        <p className="mt-5 text-3xl font-semibold tracking-tight tabular-nums">
          {formatEgp(quote.pricePerStudent)} <span className="text-base font-normal tracking-normal text-muted">per student</span>
        </p>
        <DetailList
          className="mt-5 border-y border-line"
          rows={[
            { label: "Group", value: `${quote.students} students and ${quote.freeTeacherSeats} free teacher seats` },
            { label: "Total", value: formatEgp(quote.pricePerStudent * quote.students) },
            { label: "Payment plan", value: describePlan(quote.installments) },
            { label: "Optional extras", value: quote.extras.filter((extra) => extra.offered).map((extra) => `${extra.name}, ${formatEgp(extra.price)}`).join("\n") },
            { label: "Valid until", value: formatDate(quote.validUntil) },
          ]}
        />
        <ol className="mt-5 flex flex-col gap-4">
          {quote.days.map((day, index) => (
            <li key={day.id}>
              <p className="font-medium">
                Day {index + 1}: {day.title}
              </p>
              <p className="text-muted">{day.stops.join(", ")}</p>
              {day.overnight ? <p className="text-sm text-muted">Night at {day.overnight}</p> : null}
            </li>
          ))}
        </ol>
      </article>
    </Dialog>
  );
}
