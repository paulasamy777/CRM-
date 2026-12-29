"use client";

import { closestCenter, DndContext, KeyboardSensor, PointerSensor, useSensor, useSensors } from "@dnd-kit/core";
import { arrayMove, rectSortingStrategy, SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { GripVertical } from "lucide-react";
import { useId, type ReactNode } from "react";
import { cn } from "@/lib/cn";

interface SortableListProps<T> {
  items: readonly T[];
  /** Names an item for its handle: "Move Day 2". */
  labelOf: (item: T) => string;
  onReorder: (items: T[]) => void;
  renderItem: (item: T, handle: ReactNode, index: number) => ReactNode;
  className?: string;
  itemClassName?: string;
  /** For cards that wrap over several lines. */
  grid?: boolean;
  disabled?: boolean;
}

/** Drag with a mouse or a finger, or focus the handle and use Space and the arrow keys. */
export function SortableList<T extends { id: string }>({ items, labelOf, onReorder, renderItem, className, itemClassName, grid, disabled }: SortableListProps<T>) {
  const id = useId();
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  return (
    <DndContext
      id={id}
      sensors={sensors}
      collisionDetection={closestCenter}
      onDragEnd={({ active, over }) => {
        if (!over || active.id === over.id) return;
        const indexOf = (key: unknown) => items.findIndex((item) => item.id === key);
        onReorder(arrayMove([...items], indexOf(active.id), indexOf(over.id)));
      }}
    >
      <SortableContext items={items.map((item) => item.id)} strategy={grid ? rectSortingStrategy : verticalListSortingStrategy}>
        <ol className={className}>
          {items.map((item, index) => (
            <Row key={item.id} id={item.id} label={labelOf(item)} className={itemClassName} disabled={disabled || items.length < 2}>
              {(handle) => renderItem(item, handle, index)}
            </Row>
          ))}
        </ol>
      </SortableContext>
    </DndContext>
  );
}

function Row({ id, label, className, disabled, children }: { id: string; label: string; className?: string; disabled?: boolean; children: (handle: ReactNode) => ReactNode }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id, disabled });
  return (
    <li ref={setNodeRef} style={{ transform: CSS.Translate.toString(transform), transition }} className={cn(className, isDragging && "relative z-10 bg-canvas shadow-float")}>
      {children(
        disabled ? null : (
          <button
            type="button"
            {...attributes}
            {...listeners}
            aria-label={`Move ${label}`}
            className="flex size-8 shrink-0 cursor-grab touch-none items-center justify-center rounded-lg text-muted hover:bg-subtle pointer-coarse:size-11"
          >
            <GripVertical aria-hidden="true" className="size-4" />
          </button>
        ),
      )}
    </li>
  );
}
