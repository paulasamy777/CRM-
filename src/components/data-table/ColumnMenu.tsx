"use client";

import { closestCenter, DndContext, KeyboardSensor, PointerSensor, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { Columns3, GripVertical } from "lucide-react";
import { Button, Checkbox, Panel } from "@/components/ui";
import { cn } from "@/lib/cn";
import type { TableLayoutState } from "./useTableLayout";

export function useColumnDrag(layout: Pick<TableLayoutState, "move">) {
  const sensors = useSensors(
    // A small distance, so a click on the handle is not a drag.
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (over && active.id !== over.id) layout.move(String(active.id), String(over.id));
  };
  return { sensors, onDragEnd, collisionDetection: closestCenter };
}

function ColumnRow({ id, label, on, locked, onToggle }: { id: string; label: string; on: boolean; locked?: boolean; onToggle: (on: boolean) => void }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id, disabled: locked });
  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={cn("flex min-h-10 items-center gap-2 rounded-lg bg-canvas px-1 pointer-coarse:min-h-11", isDragging && "relative z-1 shadow-float")}
    >
      <button
        type="button"
        {...attributes}
        {...listeners}
        disabled={locked}
        aria-label={`Move ${label}`}
        className="flex size-8 shrink-0 cursor-grab touch-none items-center justify-center rounded-lg text-muted enabled:hover:bg-subtle disabled:cursor-default disabled:opacity-40 pointer-coarse:size-11"
      >
        <GripVertical aria-hidden="true" className="size-4" />
      </button>
      <Checkbox label={label} checked={on} disabled={locked} onCheckedChange={onToggle} className="flex-1" />
      {locked ? <span className="pr-1 text-sm text-muted">Always on</span> : null}
    </li>
  );
}

type MenuLayout = Omit<TableLayoutState, "columns"> & { columns: { id: string; header: string; locked?: boolean }[] };

export function ColumnMenu({ layout }: { layout: MenuLayout }) {
  const drag = useColumnDrag(layout);
  return (
    <Panel
      title="Columns"
      align="end"
      className="p-2"
      trigger={
        <Button icon={<Columns3 />}>
          <span className="max-sm:sr-only min-[1400px]:max-2xl:sr-only">Columns</span>
        </Button>
      }
    >
      <p className="px-2 pt-1 pb-2 text-sm text-muted">Drag to reorder</p>
      <DndContext id="columns" {...drag}>
        <SortableContext items={layout.columns.map((column) => column.id)} strategy={verticalListSortingStrategy}>
          <ul className="flex flex-col">
            {layout.columns.map((column) => (
              <ColumnRow
                key={column.id}
                id={column.id}
                label={column.header}
                locked={column.locked}
                on={!layout.hidden.has(column.id)}
                onToggle={(on) => layout.toggle(column.id, on)}
              />
            ))}
          </ul>
        </SortableContext>
      </DndContext>
      <div className="mt-2 flex flex-col items-start border-t border-line pt-2">
        <Button variant="ghost" size="sm" disabled={Object.keys(layout.widths).length === 0} onClick={layout.resetWidths}>
          Reset column widths
        </Button>
        <Button variant="ghost" size="sm" disabled={!layout.layout} onClick={layout.resetLayout}>
          Reset to default
        </Button>
      </div>
    </Panel>
  );
}
