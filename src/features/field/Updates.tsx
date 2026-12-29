"use client";

import { useQuery } from "@tanstack/react-query";
import { BusFront, CircleCheck, PencilLine } from "lucide-react";
import { useState } from "react";
import { EmptyState } from "@/components/feedback";
import { Button, Card, Checkbox, Chip, ConfirmDialog, Textarea } from "@/components/ui";
import { api } from "@/lib/api";
import type { ArrivalInput, FieldTraveller } from "@/lib/api/schemas/field";
import { formatDateTime } from "@/lib/dates";
import { queryKeys } from "@/lib/query/keys";
import { addToOutbox, useOutbox } from "./outbox";
import { useOnline } from "./useKept";

const KINDS = {
  arrived: { button: "Arrived safely", ask: "Tell every family that everyone arrived safely?", icon: CircleCheck },
  leaving: { button: "On the way back", ask: "Tell every family that the group is on the way back?", icon: BusFront },
  custom: { button: "Write a message", ask: "Write to every family", icon: PencilLine },
};

/** One tap and a yes, and each family gets a WhatsApp. Without signal it waits on the phone (OFF-03, OFF-13). */
export function Updates({ tripId, travellers }: { tripId: string; travellers: readonly FieldTraveller[] }) {
  const [kind, setKind] = useState<ArrivalInput["kind"] | null>(null);
  const waiting = useOutbox().flatMap((item) => (item.type === "arrival" && item.tripId === tripId ? [item.input] : []));
  const list = useQuery({
    queryKey: queryKeys.field.arrivals(tripId),
    queryFn: ({ signal }) => api.field.arrivals(tripId, signal),
    refetchInterval: ({ state }) => (state.data?.some((item) => item.waiting) ? 4_000 : 60_000),
  });
  const phones = new Set(travellers.map((person) => person.booker.phone)).size;
  return (
    <div className="flex flex-col gap-5">
      <div className="grid gap-2 sm:grid-cols-3">
        {(Object.keys(KINDS) as (keyof typeof KINDS)[]).map((key) => {
          const { button, icon: Icon } = KINDS[key];
          return (
            <Button key={key} size="lg" icon={<Icon />} disabled={!phones} onClick={() => setKind(key)}>
              {button}
            </Button>
          );
        })}
      </div>
      <ul className="flex flex-col gap-3">
        {waiting.map((item) => (
          <li key={item.id}>
            <Message title={KINDS[item.kind].button} body={item.text} note="Goes out when there is signal" chip={<Chip tone="warning">Waiting</Chip>} />
          </li>
        ))}
        {list.data?.map((item) => (
          <li key={item.id}>
            <Message
              title={item.title}
              body={item.body}
              note={`${formatDateTime(item.at)}, ${item.by}`}
              chip={
                <>
                  {item.sent ? <Chip tone="success">{item.sent} sent</Chip> : null}
                  {item.waiting ? <Chip tone="warning">{item.waiting} waiting</Chip> : null}
                  {item.failed ? <Chip tone="danger">{item.failed} not sent</Chip> : null}
                </>
              }
            />
          </li>
        ))}
      </ul>
      {!waiting.length && list.data?.length === 0 ? <EmptyState title="No messages yet" description="What you send also shows in My trips on the website." /> : null}
      {!list.data && list.error ? <p className="text-center text-sm text-muted">Earlier messages show when there is signal.</p> : null}
      {kind ? <Send key={kind} tripId={tripId} kind={kind} families={phones} onClose={() => setKind(null)} /> : null}
    </div>
  );
}

function Message({ title, body, note, chip }: { title: string; body: string; note: string; chip: React.ReactNode }) {
  return (
    <Card className="p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-[16px]">{title}</h2>
        <div className="flex flex-wrap gap-1.5">{chip}</div>
      </div>
      {body ? <p className="mt-1 break-words whitespace-pre-line">{body}</p> : null}
      <p className="mt-1 text-sm text-muted">{note}</p>
    </Card>
  );
}

function Send({ tripId, kind, families, onClose }: { tripId: string; kind: ArrivalInput["kind"]; families: number; onClose: () => void }) {
  const online = useOnline();
  const [text, setText] = useState("");
  const [isPublic, setIsPublic] = useState(false);
  const [error, setError] = useState<string>();
  const who = families === 1 ? "1 family" : `${families} families`;
  const send = () => {
    if (kind === "custom" && !text.trim()) return setError("Write the message first.");
    const id = crypto.randomUUID();
    void addToOutbox({ id, tripId, type: "arrival", input: { id, kind, text: text.trim(), isPublic } });
    onClose();
  };
  return (
    <ConfirmDialog open onOpenChange={onClose} title={KINDS[kind].ask} description={online ? `${who} will get a WhatsApp now.` : `${who} will get a WhatsApp when this phone has signal.`} confirmLabel={`Send to ${who}`} onConfirm={send}>
      {kind === "custom" ? (
        <div className="flex flex-col gap-3">
          <Textarea label="Message" rows={3} maxLength={500} value={text} error={error} onChange={(event) => setText(event.target.value)} />
          <Checkbox checked={isPublic} onCheckedChange={setIsPublic} label="Also show it on the trip page" description="Everyone who opens the trip on the website can read it." />
        </div>
      ) : null}
    </ConfirmDialog>
  );
}
