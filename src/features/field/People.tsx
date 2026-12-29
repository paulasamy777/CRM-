"use client";

import { ChevronDown, Phone, Search } from "lucide-react";
import { useState } from "react";
import { DetailList } from "@/components/DetailList";
import { EmptyState } from "@/components/feedback";
import { Chip, Input } from "@/components/ui";
import type { FieldTraveller } from "@/lib/api/schemas/field";
import { formatPhone } from "@/lib/phone";

const plain = (text: string) => text.toLowerCase().replace(/[\s-]/g, "");
export const find = (travellers: readonly FieldTraveller[], q: string) => travellers.filter((person) => plain(`${person.name}|${person.code}`).includes(plain(q)));

const note = (text: string) => (/^(none|no|nothing)?$/i.test(text.trim()) ? null : text);

/** The trip sheet on the screen: health, who to call, room and bus (OFF-02). */
export function People({ travellers }: { travellers: readonly FieldTraveller[] }) {
  const [q, setQ] = useState("");
  const shown = find(travellers, q);
  return (
    <div className="flex flex-col gap-4">
      <Input label="Find a traveller" hideLabel type="search" placeholder="Name or booking code" prefix={<Search />} value={q} onChange={(event) => setQ(event.target.value)} />
      {shown.length ? (
        <ul className="divide-y divide-line rounded-card border border-line">
          {shown.map((person) => (
            <li key={person.id}>
              <Person person={person} />
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState title={travellers.length ? "Nobody has this name or code" : "Nobody is booked yet"} />
      )}
    </div>
  );
}

function Person({ person }: { person: FieldTraveller }) {
  const [medical, dietary, requests] = [note(person.health.medical), note(person.health.dietary), note(person.health.requests)];
  return (
    <details className="group">
      <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 px-4 py-2 -outline-offset-2 [&::-webkit-details-marker]:hidden">
        <span className="min-w-0 flex-1">
          <span className="block break-words">{person.name}</span>
          <span className="block text-sm break-words text-muted">{[person.grade, person.room, person.bus].filter(Boolean).join(" · ") || person.code}</span>
        </span>
        {medical ? <Chip tone="danger">Medical</Chip> : null}
        {person.permission === "signed" ? null : <Chip tone="warning">No slip</Chip>}
        <ChevronDown aria-hidden="true" className="size-4 shrink-0 text-muted transition-transform duration-150 group-open:rotate-180" />
      </summary>
      <div className="border-t border-line bg-panel px-4 pb-4">
        <DetailList
          narrow
          rows={[
            { label: "Medical", value: medical ?? "Nothing written" },
            { label: "Food", value: dietary },
            { label: "Requests", value: requests },
            { label: "School", value: person.school },
            { label: "Room", value: person.room },
            { label: "Bus", value: person.bus },
            { label: "Booking", value: person.code },
            { label: "Photos", value: person.photoConsent ? "Other families may see them" : "Blurred for other families" },
          ]}
        />
        <div className="flex flex-col gap-2">
          <CallLink who={`${person.emergency.name}, emergency`} phone={person.emergency.phone} />
          {person.booker.phone === person.emergency.phone ? null : <CallLink who={`${person.booker.name}, booked`} phone={person.booker.phone} />}
        </div>
      </div>
    </details>
  );
}

const CallLink = ({ who, phone }: { who: string; phone: string }) => (
  <a href={`tel:${phone}`} className="flex min-h-11 items-center gap-3 rounded-control border border-line bg-canvas px-3 py-2">
    <Phone aria-hidden="true" className="size-4 shrink-0" />
    <span className="min-w-0 flex-1 break-words">{who}</span>
    <span className="shrink-0 text-sm text-muted tabular-nums">{formatPhone(phone)}</span>
  </a>
);
