"use client";

import { ExternalLink, RotateCw, ZoomIn, ZoomOut } from "lucide-react";
import { useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { Button, IconButton } from "@/components/ui";
import { cn } from "@/lib/cn";

const MAX_ZOOM = 5;
const STEP = 60;

/**
 * One side of an ID: zoom, turn and drag. A plain <img> with the signed link, because the image
 * optimizer would keep copies of private IDs on the server (design 9.4).
 */
export function FileViewer({ url, kind, label, onExpired }: { url: string; kind: "image" | "pdf"; label: string; /** The link stopped working, so ask for a new one. */ onExpired: () => void }) {
  const [zoom, setZoom] = useState(1);
  const [turns, setTurns] = useState(0);
  const [move, setMove] = useState({ x: 0, y: 0 });
  const [failed, setFailed] = useState(false);
  const drag = useRef<{ x: number; y: number } | null>(null);

  const zoomTo = (next: number) => {
    const value = Math.min(MAX_ZOOM, Math.max(1, next));
    setZoom(value);
    if (value === 1) setMove({ x: 0, y: 0 });
  };
  const moveBy = (x: number, y: number) => setMove((at) => ({ x: at.x + x, y: at.y + y }));

  const onPointerDown = (event: PointerEvent) => {
    if (zoom === 1) return;
    drag.current = { x: event.clientX, y: event.clientY };
    event.currentTarget.setPointerCapture(event.pointerId);
  };
  const onPointerMove = (event: PointerEvent) => {
    if (!drag.current) return;
    moveBy(event.clientX - drag.current.x, event.clientY - drag.current.y);
    drag.current = { x: event.clientX, y: event.clientY };
  };
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === "+" || event.key === "=") zoomTo(zoom + 1);
    else if (event.key === "-") zoomTo(zoom - 1);
    else if (zoom > 1 && event.key.startsWith("Arrow")) {
      if (event.key === "ArrowLeft") moveBy(STEP, 0);
      if (event.key === "ArrowRight") moveBy(-STEP, 0);
      if (event.key === "ArrowUp") moveBy(0, STEP);
      if (event.key === "ArrowDown") moveBy(0, -STEP);
    } else return;
    // The page uses the arrow keys too, to go to the next upload.
    event.preventDefault();
    event.stopPropagation();
  };

  const isSideways = turns % 2 !== 0;
  return (
    <figure className="min-w-0">
      <div className="relative aspect-[8/5] overflow-hidden rounded-card border border-line bg-subtle">
        {failed ? (
          <div className="flex size-full flex-col items-center justify-center gap-3 p-4 text-center">
            <p>The private link has run out.</p>
            <Button
              size="sm"
              onClick={() => {
                setFailed(false);
                onExpired();
              }}
            >
              Load it again
            </Button>
          </div>
        ) : kind === "pdf" ? (
          <iframe src={url} title={label} className="size-full bg-white" />
        ) : (
          <div
            role="group"
            tabIndex={0}
            aria-label={`${label}. Plus and minus zoom, arrow keys move.`}
            onKeyDown={onKeyDown}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={() => (drag.current = null)}
            onPointerCancel={() => (drag.current = null)}
            onDoubleClick={() => zoomTo(zoom === 1 ? 2.5 : 1)}
            className={cn("size-full -outline-offset-2", zoom > 1 && "cursor-grab touch-none active:cursor-grabbing")}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={url}
              alt={label}
              draggable={false}
              referrerPolicy="no-referrer"
              onError={() => setFailed(true)}
              className="size-full object-contain transition-transform duration-150 select-none"
              // Turned sideways, the photo has to fit the height of the frame.
              style={{ transform: `translate(${move.x}px, ${move.y}px) rotate(${turns * 90}deg) scale(${zoom * (isSideways ? 0.625 : 1)})` }}
            />
          </div>
        )}
      </div>
      <figcaption className="mt-1.5 flex min-h-9 items-center justify-between gap-2 text-sm text-muted">
        {label}
        <span className="flex items-center">
          {kind === "image" && !failed ? (
            <>
              <IconButton label={`Zoom out: ${label}`} disabled={zoom === 1} onClick={() => zoomTo(zoom - 1)}>
                <ZoomOut />
              </IconButton>
              <IconButton label={`Zoom in: ${label}`} disabled={zoom === MAX_ZOOM} onClick={() => zoomTo(zoom + 1)}>
                <ZoomIn />
              </IconButton>
              <IconButton label={`Turn: ${label}`} onClick={() => setTurns(turns + 1)}>
                <RotateCw />
              </IconButton>
            </>
          ) : null}
          {kind === "pdf" ? (
            <a href={url} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-9 items-center gap-1.5 rounded-lg px-2 text-text hover:underline">
              Open in a new tab <ExternalLink aria-hidden="true" className="size-4" />
            </a>
          ) : null}
        </span>
      </figcaption>
    </figure>
  );
}
