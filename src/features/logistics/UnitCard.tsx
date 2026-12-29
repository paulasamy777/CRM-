"use client";

import { useDroppable } from "@dnd-kit/core";
import { TriangleAlert } from "lucide-react";
import { Button, Card } from "@/components/ui";
import type { Board, Unit } from "@/lib/api/schemas/logistics";
import { cn } from "@/lib/cn";
import { toBlocks, warningsOf } from "@/lib/rooming";
import { BlockRow } from "./BlockRow";

export function UnitCard({ unit, board, onEdit, onMove, onSeat }: { unit: Unit; board: Board; onEdit: () => void; onMove: (ids: string[], unitId: string | null) => void; onSeat: (id: string) => void }) {
  const { setNodeRef, isOver } = useDroppable({ id: unit.id });
  const inside = board.travellers.filter((item) => item.unitId === unit.id);
  const people = board.kind === "buses" ? inside.toSorted((a, b) => (a.seat ?? 0) - (b.seat ?? 0)) : inside;
  const { over, mixed, split } = warningsOf(board, unit.id);
  const warnings = [over ? `${over} more than it holds` : null, mixed ? "Girls and boys together" : null, ...split.map((pair) => `${pair} are apart`)].filter(Boolean);
  const isFull = inside.length >= unit.capacity;
  return (
    <li ref={setNodeRef} className="min-w-0">
      <Card aria-label={unit.name} className={cn("overflow-hidden", isOver && "outline-2 outline-focus")}>
        <div className="flex items-center gap-3 border-b border-line py-2.5 pr-2 pl-4">
          <h3 className="min-w-0 flex-1 truncate font-medium">{unit.name}</h3>
          <span className={cn("text-sm tabular-nums", over ? "text-danger" : isFull ? "text-success" : "text-muted")}>
            {inside.length} of {unit.capacity}
          </span>
          {board.canEdit ? (
            <Button size="sm" variant="ghost" onClick={onEdit}>
              Edit<span className="sr-only"> {unit.name}</span>
            </Button>
          ) : null}
        </div>
        {warnings.length ? (
          <ul className="border-b border-warning-line bg-warning-bg px-4 py-2 text-sm">
            {warnings.map((text) => (
              <li key={text} className="flex items-start gap-2 py-0.5">
                <TriangleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-warning" />
                {text}
              </li>
            ))}
          </ul>
        ) : null}
        {people.length ? (
          <ul className={cn("divide-y divide-line", board.kind === "buses" && "max-h-[32rem] overflow-y-auto")}>
            {toBlocks(people).map((block) => (
              <BlockRow key={block[0].id} block={block} ids={block.map((item) => item.id)} board={board} onMove={(unitId) => onMove(block.map((item) => item.id), unitId)} onSeat={onSeat} />
            ))}
          </ul>
        ) : (
          <p className="px-4 py-5 text-sm text-muted">{board.canEdit ? "Empty. Drag students here, or use their Move menu." : "Empty"}</p>
        )}
      </Card>
    </li>
  );
}
