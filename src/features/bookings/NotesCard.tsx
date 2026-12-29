"use client";

import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { HistoryList } from "@/components/History";
import { useBookingSaved } from "@/components/payments/useBookingSaved";
import { SaveError } from "@/components/SaveError";
import { Button, Card, Chip, Segmented, Textarea } from "@/components/ui";
import { api } from "@/lib/api";
import type { BookingDetail } from "@/lib/api/schemas/booking";
import { formatDateTime } from "@/lib/dates";

type Tab = "notes" | "history" | "messages";

export function NotesCard({ booking }: { booking: BookingDetail }) {
  const [tab, setTab] = useState<Tab>("notes");
  const [text, setText] = useState("");
  const saved = useBookingSaved();
  const add = useMutation({
    mutationFn: () => api.bookings.addNote(booking.id, text.trim()),
    onSuccess: (next) => {
      saved(next);
      setText("");
    },
  });
  return (
    <Card className="p-4 sm:p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2>Notes and history</h2>
        <Segmented
          label="Show"
          value={tab}
          onValueChange={setTab}
          options={[
            { value: "notes", label: "Notes" },
            { value: "history", label: "History" },
            { value: "messages", label: "Messages" },
          ]}
        />
      </div>
      {tab === "notes" ? (
        <>
          {booking.allowedActions.includes("note") ? (
            <form
              className="mb-4 flex flex-col items-start gap-3"
              onSubmit={(event) => {
                event.preventDefault();
                if (text.trim()) add.mutate();
              }}
            >
              <Textarea label="New note" className="w-full" rows={2} hint="Only the team sees notes." value={text} onChange={(event) => setText(event.target.value)} />
              <SaveError error={add.error} />
              <Button type="submit" size="sm" loading={add.isPending} disabled={!text.trim()}>
                Add note
              </Button>
            </form>
          ) : null}
          {booking.notes.length ? (
            <ul className="divide-y divide-line border-t border-line">
              {booking.notes.map((note) => (
                <li key={note.id} className="py-3">
                  <p className="break-words whitespace-pre-line">{note.text}</p>
                  <p className="text-sm text-muted">
                    {note.by}, {formatDateTime(note.at)}
                  </p>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-muted">No notes yet.</p>
          )}
        </>
      ) : tab === "history" ? (
        <HistoryList entries={booking.history} />
      ) : booking.messages.length ? (
        <ul className="divide-y divide-line">
          {booking.messages.map((message) => (
            <li key={message.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-3">
              <div>
                <p>{message.name}</p>
                <p className="text-sm text-muted">
                  {message.channel === "whatsapp" ? "WhatsApp" : "Email"}, {formatDateTime(message.at)}
                </p>
              </div>
              {message.status === "failed" ? <Chip tone="danger">Not delivered</Chip> : <span className="text-sm text-muted">Sent</span>}
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-muted">Nothing was sent to this family yet.</p>
      )}
    </Card>
  );
}
