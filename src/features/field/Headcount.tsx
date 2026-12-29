"use client";

import { Check, Plus, ScanLine, Search } from "lucide-react";
import { useState } from "react";
import { EmptyState } from "@/components/feedback";
import { Button, Dialog, IconButton, Input, Select } from "@/components/ui";
import type { FieldTraveller, Roster, Scan } from "@/lib/api/schemas/field";
import { cn } from "@/lib/cn";
import { onBoard, stopsOf } from "./headcount";
import { Scanner } from "./Scanner";
import { find } from "./People";

/** Who is on board and who is missing, by scanning a pass or by tapping a name (OFF-01, OFF-11). */
export function Headcount({ roster: { travellers }, scans, onMark }: { roster: Roster; scans: readonly Scan[]; onMark: (bookingId: string, stop: string, present: boolean) => void }) {
  const [added, setAdded] = useState<string[]>([]);
  const stops = stopsOf(scans, added);
  const [picked, setPicked] = useState<string | null>(null);
  // The stop with the last scan, so everyone on the same trip counts at the same place.
  const stop = picked ?? scans.reduce<Scan | null>((last, scan) => (last && last.at > scan.at ? last : scan), null)?.stop ?? stops[0];
  const [q, setQ] = useState("");
  const [scanning, setScanning] = useState(false);
  const [adding, setAdding] = useState(false);

  const here = onBoard(scans, stop);
  const count = travellers.filter((person) => here.has(person.id)).length;
  const missing = travellers.length - count;
  const shown = find(travellers, q);
  const groups = [
    { title: "Missing", people: shown.filter((person) => !here.has(person.id)) },
    { title: "On board", people: shown.filter((person) => here.has(person.id)) },
  ].filter((group) => group.people.length);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-end gap-2">
        <Select label="Stop" value={stop} onChange={(event) => setPicked(event.target.value)} options={stops.map((value) => ({ value, label: value }))} className="min-w-0 flex-1" />
        <IconButton label="Add a stop" variant="outline" size="md" onClick={() => setAdding(true)}>
          <Plus />
        </IconButton>
      </div>
      <div className="rounded-card border border-line p-4">
        <p role="status" className="flex items-baseline gap-2">
          <span className="text-4xl font-semibold tabular-nums">{count}</span>
          <span className="text-muted">of {travellers.length} on board</span>
        </p>
        <p className={cn("mt-1", missing ? "text-warning" : "text-success")}>{missing ? `${missing} missing` : "Everyone is here"}</p>
        <div className="mt-3 h-2 overflow-hidden rounded-full bg-subtle" aria-hidden="true">
          <div className="h-full rounded-full bg-chart-good transition-[width] duration-300" style={{ width: `${travellers.length ? (count / travellers.length) * 100 : 0}%` }} />
        </div>
        <Button variant="primary" size="lg" icon={<ScanLine />} className="mt-4 w-full" onClick={() => setScanning(true)}>
          Scan boarding passes
        </Button>
      </div>
      <Input label="Find a traveller" hideLabel type="search" placeholder="Name or booking code" prefix={<Search />} value={q} onChange={(event) => setQ(event.target.value)} />
      {groups.length ? null : <EmptyState title={travellers.length ? "Nobody has this name or code" : "Nobody is booked yet"} />}
      {groups.map(({ title, people }) => (
        <section key={title}>
          <h2 className="mb-2 text-sm text-muted">
            {title} · {people.length}
          </h2>
          <ul className="divide-y divide-line rounded-card border border-line">
            {people.map((person) => (
              <li key={person.id}>
                <PersonToggle person={person} on={here.has(person.id)} onToggle={(present) => onMark(person.id, stop, present)} />
              </li>
            ))}
          </ul>
        </section>
      ))}
      <Scanner open={scanning} onOpenChange={setScanning} travellers={travellers} here={here} stop={stop} count={count} onScan={(id) => onMark(id, stop, true)} />
      {adding ? (
        <AddStop
          taken={stops}
          onClose={() => setAdding(false)}
          onAdd={(name) => {
            setAdded([...added, name]);
            setPicked(name);
            setAdding(false);
          }}
        />
      ) : null}
    </div>
  );
}

function PersonToggle({ person, on, onToggle }: { person: FieldTraveller; on: boolean; onToggle: (present: boolean) => void }) {
  return (
    <button type="button" aria-pressed={on} onClick={() => onToggle(!on)} className="flex min-h-14 w-full items-center gap-3 px-4 py-2 text-left -outline-offset-2">
      <span aria-hidden="true" className={cn("flex size-7 shrink-0 items-center justify-center rounded-full border-2 transition-colors duration-150", on ? "border-success bg-success text-canvas" : "border-control-line")}>
        {on ? <Check className="size-4" strokeWidth={3} /> : null}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block break-words">{person.name}</span>{" "}
        <span className="block text-sm break-words text-muted">{[person.bus, person.grade].filter(Boolean).join(" · ")} <span className="whitespace-nowrap">{person.code}</span></span>
      </span>
    </button>
  );
}

function AddStop({ taken, onAdd, onClose }: { taken: string[]; onAdd: (name: string) => void; onClose: () => void }) {
  const [name, setName] = useState("");
  const [error, setError] = useState<string>();
  const save = () => {
    const clean = name.trim();
    if (!clean) return setError("Write a name, such as Lunch.");
    if (taken.some((stop) => stop.toLowerCase() === clean.toLowerCase())) return setError("This stop is already there.");
    onAdd(clean);
  };
  return (
    <Dialog
      open
      onOpenChange={onClose}
      size="sm"
      title="Add a stop"
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="strong" onClick={save}>
            Add stop
          </Button>
        </>
      }
    >
      <form
        onSubmit={(event) => {
          event.preventDefault();
          save();
        }}
      >
        <Input label="Name" maxLength={40} autoFocus value={name} error={error} onChange={(event) => setName(event.target.value)} />
      </form>
    </Dialog>
  );
}
