"use client";

import { Plus, Trash2 } from "lucide-react";
import { useId, useState } from "react";
import { SortableList } from "@/components/SortableList";
import { Button, Checkbox, Dialog, Input, Textarea } from "@/components/ui";
import type { Meal, TripDay } from "@/lib/api/schemas/trip";
import { addDays, formatWeekday, type IsoDate } from "@/lib/dates";

const MEALS: { key: Meal; label: string }[] = [
  { key: "breakfast", label: "Breakfast" },
  { key: "lunch", label: "Lunch" },
  { key: "dinner", label: "Dinner" },
];

const describe = (day: TripDay, index: number, startDate?: IsoDate) =>
  [
    `Day ${index + 1}`,
    startDate ? formatWeekday(addDays(startDate, index)).split(" ").slice(0, 3).join(" ") : null,
    day.stops.length === 1 ? "1 stop" : `${day.stops.length} stops`,
  ]
    .filter(Boolean)
    .join(" · ");

/** One row per day (DSH-81). A day opens in a dialog. `onChange` gets the whole new list. */
export function DayList({ days, onChange, startDate, readOnly, saving, error }: { days: readonly TripDay[]; onChange: (days: TripDay[]) => void | Promise<unknown>; startDate?: IsoDate; readOnly?: boolean; saving?: boolean; error?: string }) {
  const [open, setOpen] = useState<{ day: TripDay; isNew: boolean } | null>(null);
  const save = async (day: TripDay) => {
    try {
      await onChange(open?.isNew ? [...days, day] : days.map((item) => (item.id === day.id ? day : item)));
      setOpen(null);
    } catch {
      // The dialog stays open and shows `error`.
    }
  };
  return (
    <>
      <SortableList
        items={days}
        disabled={readOnly}
        labelOf={(day) => day.title || "the empty day"}
        onReorder={(next) => void Promise.resolve(onChange(next)).catch(() => {})}
        className="divide-y divide-line rounded-card border border-line bg-canvas"
        renderItem={(day, handle, index) => (
          <div className="flex items-center gap-2 p-3">
            {handle}
            <div className="min-w-0 flex-1">
              <p className="font-medium break-words">{day.title || <span className="text-muted">No title yet</span>}</p>
              <p className="text-sm text-muted">{describe(day, index, startDate)}</p>
            </div>
            <Button variant="ghost" size="sm" onClick={() => setOpen({ day, isNew: false })}>
              Open<span className="sr-only"> day {index + 1}</span>
            </Button>
          </div>
        )}
      />
      {readOnly ? null : (
        <Button
          variant="ghost"
          size="sm"
          icon={<Plus />}
          className="mt-2 -ml-2 self-start"
          onClick={() => setOpen({ day: { id: crypto.randomUUID(), title: "", stops: [], meals: [], overnight: null }, isNew: true })}
        >
          Add day
        </Button>
      )}
      {open ? (
        <DayDialog
          key={open.day.id}
          day={open.day}
          number={open.isNew ? days.length + 1 : days.findIndex((item) => item.id === open.day.id) + 1}
          readOnly={readOnly}
          saving={saving}
          error={error}
          onClose={() => setOpen(null)}
          onSave={save}
          onRemove={
            open.isNew || readOnly
              ? undefined
              : async () => {
                  try {
                    await onChange(days.filter((item) => item.id !== open.day.id));
                    setOpen(null);
                  } catch {
                    // Same as above.
                  }
                }
          }
        />
      ) : null}
    </>
  );
}

function DayDialog({ day, number, readOnly, saving, error, onClose, onSave, onRemove }: { day: TripDay; number: number; readOnly?: boolean; saving?: boolean; error?: string; onClose: () => void; onSave: (day: TripDay) => void; onRemove?: () => void }) {
  const [title, setTitle] = useState(day.title);
  const [stops, setStops] = useState(day.stops.join("\n"));
  const [meals, setMeals] = useState(day.meals);
  const [overnight, setOvernight] = useState(day.overnight ?? "");
  const [isMissing, setMissing] = useState(false);
  const formId = useId();
  if (readOnly) {
    return (
      <Dialog open onOpenChange={(next) => !next && onClose()} title={`Day ${number}: ${day.title}`}>
        <ol className="list-decimal space-y-1.5 pl-5">
          {day.stops.map((stop, index) => (
            <li key={index}>{stop}</li>
          ))}
        </ol>
        <p className="mt-4 text-muted">
          {MEALS.filter(({ key }) => day.meals.includes(key))
            .map(({ label }) => label)
            .join(", ") || "No meals"}
          {day.overnight ? ` · Night at ${day.overnight}` : ""}
        </p>
      </Dialog>
    );
  }
  return (
    <Dialog
      open
      onOpenChange={(next) => !next && !saving && onClose()}
      title={`Day ${number}`}
      footer={
        <>
          {onRemove ? (
            <Button variant="ghost" icon={<Trash2 />} disabled={saving} onClick={onRemove} className="text-danger sm:mr-auto">
              Remove day
            </Button>
          ) : null}
          <Button disabled={saving} onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form={formId} variant="strong" loading={saving}>
            Save
          </Button>
        </>
      }
    >
      <form
        id={formId}
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          event.stopPropagation();
          setMissing(!title.trim());
          if (!title.trim()) return;
          onSave({
            ...day,
            title: title.trim(),
            stops: stops
              .split("\n")
              .map((stop) => stop.trim())
              .filter(Boolean),
            meals: MEALS.map(({ key }) => key).filter((key) => meals.includes(key)),
            overnight: overnight.trim() || null,
          });
        }}
      >
        <Input
          label="Title"
          value={title}
          onChange={(event) => {
            setTitle(event.target.value);
            setMissing(false);
          }}
          error={isMissing ? "Give the day a title" : undefined}
        />
        <Textarea label="Stops" hint="One per line, in order." rows={5} value={stops} onChange={(event) => setStops(event.target.value)} />
        <fieldset>
          <legend className="mb-2 text-sm font-medium">Meals</legend>
          <div className="flex flex-wrap gap-x-6 gap-y-3">
            {MEALS.map(({ key, label }) => (
              <Checkbox key={key} label={label} checked={meals.includes(key)} onCheckedChange={(on) => setMeals(on ? [...meals, key] : meals.filter((meal) => meal !== key))} />
            ))}
          </div>
        </fieldset>
        <Input label="Overnight" hint="Leave it empty on the last day." value={overnight} onChange={(event) => setOvernight(event.target.value)} />
        {error ? (
          <p role="alert" className="text-sm text-danger">
            {error}
          </p>
        ) : null}
      </form>
    </Dialog>
  );
}
