/** Bars that lie down, for names that are too long for an axis. The first one is not always the longest. */
export function BarList({ items, format }: { items: { id: string; name: string; value: number }[]; format: (value: number) => string }) {
  const max = Math.max(1, ...items.map((item) => item.value));
  return (
    <ul className="flex flex-col gap-3.5">
      {items.map((item) => (
        <li key={item.id}>
          <div className="mb-1.5 flex items-baseline justify-between gap-4 text-sm">
            <span className="min-w-0 truncate">{item.name}</span>
            <span className="shrink-0 font-medium tabular-nums">{format(item.value)}</span>
          </div>
          <div className="h-2.5 rounded-r bg-subtle">
            <div className="h-full min-w-0.5 rounded-r bg-chart-1" style={{ width: `${(item.value / max) * 100}%` }} />
          </div>
        </li>
      ))}
    </ul>
  );
}
