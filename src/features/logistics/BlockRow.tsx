"use client";

import { useDraggable } from "@dnd-kit/core";
import { Check, Ellipsis, GripVertical, Link2 } from "lucide-react";
import { Checkbox, IconButton, Menu, MenuItem, MenuLabel } from "@/components/ui";
import type { Board } from "@/lib/api/schemas/logistics";
import { cn } from "@/lib/cn";
import type { Block } from "@/lib/rooming";
import { COPY } from "./copy";

/** One student, or two friends who move together. The menu does everything that dragging does (design 10.3). */
export function BlockRow({ block, ids, board, selected, onSelect, onMove, onSeat }: { block: Block; /** Everyone a move from this row takes along. */ ids: string[]; board: Board; selected?: boolean; onSelect?: (on: boolean) => void; onMove: (unitId: string | null) => void; onSeat?: (id: string) => void }) {
  const { kind, units, travellers, canEdit } = board;
  const { unitId } = block[0];
  const names = block.map((item) => item.name).join(" and ");
  const { setNodeRef, listeners, isDragging } = useDraggable({ id: `${unitId ?? "waiting"}-${block[0].id}`, data: { ids }, disabled: !canEdit });
  const moving = ids.length > block.length ? `${ids.length} students` : names;
  return (
    <li ref={setNodeRef} className={cn("flex items-center gap-2 px-3 py-2", isDragging && "opacity-40", selected && "bg-selected")}>
      {/* For the mouse and fingers only. The menu is the way for keyboards. */}
      {canEdit ? (
        <span {...listeners} aria-hidden="true" className="flex size-7 shrink-0 cursor-grab touch-none items-center justify-center rounded-lg text-muted hover:bg-subtle pointer-coarse:size-10">
          <GripVertical className="size-4" />
        </span>
      ) : null}
      {canEdit && onSelect ? <Checkbox hideLabel label={`Select ${names}`} checked={Boolean(selected)} onCheckedChange={onSelect} /> : null}
      <div className="min-w-0 flex-1 text-sm">
        {block.map((item, index) => (
          <p key={item.id} className="flex items-center gap-1.5">
            <span className="min-w-0 truncate">{item.name}</span>
            {item.seat ? <span className="shrink-0 text-muted tabular-nums">seat {item.seat}</span> : null}
            {index === 0 && block.length === 2 ? <Link2 aria-label="Friends, together" role="img" className="size-3.5 shrink-0 text-muted" /> : null}
          </p>
        ))}
        {block.length === 1 && block[0].grade && unitId === null ? <p className="text-muted">{block[0].grade}</p> : null}
      </div>
      {canEdit ? (
        <Menu
          trigger={
            <IconButton label={`Move ${names}`}>
              <Ellipsis />
            </IconButton>
          }
        >
          <MenuLabel>Move {moving} to</MenuLabel>
          <div className="max-h-72 overflow-y-auto">
            {units.map((unit) => {
              const free = unit.capacity - travellers.filter((item) => item.unitId === unit.id).length;
              const isHere = unit.id === unitId;
              return (
                <MenuItem key={unit.id} disabled={isHere || free < ids.length} onSelect={() => onMove(unit.id)}>
                  <span className="min-w-0 flex-1 truncate">{unit.name}</span>
                  <span className="text-sm text-muted">{isHere ? <Check aria-label="Here now" role="img" /> : free > 0 ? `${free} free` : "Full"}</span>
                </MenuItem>
              );
            })}
            {units.length === 0 ? <MenuItem disabled>{`Add a ${COPY[kind].one} first`}</MenuItem> : null}
          </div>
          {kind === "buses" && onSeat
            ? block.map((item) => (
                <MenuItem key={item.id} onSelect={() => onSeat(item.id)}>
                  {`Change ${block.length > 1 ? `${item.name}'s seat` : "the seat"}`}
                </MenuItem>
              ))
            : null}
          {unitId !== null ? <MenuItem onSelect={() => onMove(null)}>Take out</MenuItem> : null}
        </Menu>
      ) : null}
    </li>
  );
}
