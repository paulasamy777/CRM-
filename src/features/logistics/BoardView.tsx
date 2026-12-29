"use client";

import { DndContext, DragOverlay, PointerSensor, pointerWithin, useDroppable, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { Plus } from "lucide-react";
import { useState } from "react";
import { EmptyState } from "@/components/feedback";
import { Button, Card, Input, Segmented } from "@/components/ui";
import type { Board, Unit } from "@/lib/api/schemas/logistics";
import { cn } from "@/lib/cn";
import { toBlocks, type Block } from "@/lib/rooming";
import { BlockRow } from "./BlockRow";
import { COPY } from "./copy";
import { SeatDialog } from "./SeatDialog";
import { AddUnitsDialog, EditUnitDialog } from "./UnitDialogs";
import { UnitCard } from "./UnitCard";
import { useMove } from "./useBoard";

type Gender = "all" | "female" | "male";

export function BoardView({ board }: { board: Board }) {
  const { kind, units, travellers, canEdit } = board;
  const copy = COPY[kind];
  const move = useMove(board);
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }));
  const [dragging, setDragging] = useState<string[] | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<Unit | null>(null);
  const [seatOf, setSeatOf] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [gender, setGender] = useState<Gender>("all");

  const waiting = travellers.filter((item) => item.unitId === null);
  const needle = q.trim().toLowerCase();
  const blocks = toBlocks(waiting).filter((block) => block.some((item) => item.name.toLowerCase().includes(needle)) && (gender === "all" || block.some((item) => item.gender === gender)));
  // Someone else may have placed a selected person in the meantime.
  const chosen = selected.filter((id) => waiting.some((item) => item.id === id));

  /** A move takes the whole selection along when it starts from a selected row. */
  const idsFor = (block: Block) => {
    const ids = block.map((item) => item.id);
    return ids.some((id) => chosen.includes(id)) ? chosen : ids;
  };
  const moveTo = (ids: string[], unitId: string | null) => {
    if (ids.every((id) => travellers.find((item) => item.id === id)?.unitId === unitId)) return;
    move.mutate({ bookingIds: ids, unitId });
    setSelected([]);
  };
  const onDragEnd = ({ over }: DragEndEvent) => {
    if (over && dragging) moveTo(dragging, over.id === "waiting" ? null : String(over.id));
    setDragging(null);
  };
  const toggle = (block: Block, on: boolean) => {
    const ids = block.map((item) => item.id);
    setSelected((now) => (on ? [...new Set([...now, ...ids])] : now.filter((id) => !ids.includes(id))));
  };
  const seated = seatOf ? travellers.find((item) => item.id === seatOf) : undefined;

  return (
    <DndContext id={`${kind}-board`} sensors={sensors} collisionDetection={pointerWithin} onDragStart={({ active }) => setDragging(active.data.current?.ids as string[])} onDragEnd={onDragEnd} onDragCancel={() => setDragging(null)}>
      <div className="grid items-start gap-6 lg:grid-cols-[20rem_minmax(0,1fr)]">
        <Waiting>
          <div className="border-b border-line p-4">
            <h2>Without a {copy.one}</h2>
            <p aria-live="polite" className="text-sm text-muted">
              {waiting.length ? `${waiting.length} of ${travellers.length} students` : travellers.length ? `All ${travellers.length} students have a place` : "Nobody has a confirmed booking yet"}
            </p>
            {waiting.length ? (
              <div className="mt-3 flex flex-col gap-3">
                <Input label="Search students" hideLabel type="search" placeholder="Search students" value={q} onChange={(event) => setQ(event.target.value)} />
                <Segmented
                  label="Gender"
                  value={gender}
                  onValueChange={setGender}
                  className="self-start"
                  options={[
                    { value: "all", label: "All" },
                    { value: "female", label: "Girls" },
                    { value: "male", label: "Boys" },
                  ]}
                />
              </div>
            ) : null}
          </div>
          {blocks.length ? (
            <ul className="divide-y divide-line overflow-y-auto max-lg:max-h-[50dvh] lg:max-h-[calc(100dvh-20rem)]">
              {blocks.map((block) => (
                <BlockRow
                  key={block[0].id}
                  block={block}
                  ids={idsFor(block)}
                  board={board}
                  selected={block.some((item) => chosen.includes(item.id))}
                  onSelect={(on) => toggle(block, on)}
                  onMove={(unitId) => moveTo(idsFor(block), unitId)}
                />
              ))}
            </ul>
          ) : waiting.length ? (
            <p className="p-4 text-muted">Nobody matches.</p>
          ) : null}
        </Waiting>
        <section aria-label={copy.title} className="min-w-0">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
            <p className="text-muted">{units.length ? `${units.length} ${units.length === 1 ? copy.one : copy.many}, ${units.reduce((sum, unit) => sum + unit.capacity, 0)} places` : ""}</p>
            {canEdit && units.length ? (
              <Button icon={<Plus />} onClick={() => setAdding(true)}>
                {copy.add}
              </Button>
            ) : null}
          </div>
          {units.length ? (
            <ul className={cn("grid items-start gap-4", kind === "rooms" ? "sm:grid-cols-2 min-[1400px]:grid-cols-3" : "xl:grid-cols-2")}>
              {units.map((unit) => (
                <UnitCard key={unit.id} unit={unit} board={board} onEdit={() => setEditing(unit)} onMove={moveTo} onSeat={setSeatOf} />
              ))}
            </ul>
          ) : (
            <EmptyState
              title={`No ${copy.many} yet`}
              description={copy.empty}
              action={
                canEdit ? (
                  <Button variant="primary" icon={<Plus />} onClick={() => setAdding(true)}>
                    {copy.add}
                  </Button>
                ) : null
              }
            />
          )}
        </section>
      </div>
      <DragOverlay dropAnimation={null}>
        {dragging ? (
          <div className="w-fit rounded-control border border-line bg-canvas px-3 py-2 font-medium shadow-float">{dragging.length > 2 ? `${dragging.length} students` : dragging.map((id) => travellers.find((item) => item.id === id)?.name).join(" and ")}</div>
        ) : null}
      </DragOverlay>
      {adding ? <AddUnitsDialog board={board} onClose={() => setAdding(false)} /> : null}
      {editing ? <EditUnitDialog key={editing.id} board={board} unit={editing} onClose={() => setEditing(null)} /> : null}
      {seated ? <SeatDialog board={board} traveller={seated} onClose={() => setSeatOf(null)} onPick={(seat) => { move.mutate({ bookingIds: [seated.id], unitId: seated.unitId, seat }); setSeatOf(null); }} /> : null}
    </DndContext>
  );
}

function Waiting({ children }: { children: React.ReactNode }) {
  const { setNodeRef, isOver } = useDroppable({ id: "waiting" });
  return (
    <div ref={setNodeRef} className="lg:sticky lg:top-6">
      <Card className={cn("overflow-hidden", isOver && "outline-2 outline-focus")}>{children}</Card>
    </div>
  );
}
