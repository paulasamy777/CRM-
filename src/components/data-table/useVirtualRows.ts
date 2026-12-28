import { useEffect, useState, type RefObject } from "react";

/** Up to this many rows, a plain table is simpler and just as fast (design 8.3). */
const LIMIT = 100;
const EXTRA = 12;

interface Window {
  slice: [number, number];
  before: number;
  after: number;
}

/**
 * Draws only the rows near the screen on long pages. Every row has the same height, so the
 * position is a division and needs no measuring.
 */
export function useVirtualRows(body: RefObject<HTMLElement | null>, count: number, rowHeight: number): Window {
  const active = count > LIMIT;
  const [first, setFirst] = useState(0);
  const [visible, setVisible] = useState(40);

  useEffect(() => {
    if (!active) return;
    const update = () => {
      const top = body.current?.getBoundingClientRect().top ?? 0;
      // Steps of a few rows, so most scroll events change nothing.
      setFirst(Math.max(0, Math.floor(-top / rowHeight / 4) * 4 - EXTRA));
      setVisible(Math.ceil(window.innerHeight / rowHeight) + EXTRA * 2 + 4);
    };
    update();
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => {
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, [active, body, count, rowHeight]);

  if (!active) return { slice: [0, count], before: 0, after: 0 };
  const start = Math.min(first, Math.max(0, count - visible));
  const end = Math.min(count, start + visible);
  return { slice: [start, end], before: start * rowHeight, after: (count - end) * rowHeight };
}
