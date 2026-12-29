"use client";

import jsQR from "jsqr";
import { CircleAlert, CircleCheck } from "lucide-react";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { Button, Dialog } from "@/components/ui";
import { readBoardingCode, type FieldTraveller } from "@/lib/api/schemas/field";
import { cn } from "@/lib/cn";

type Result = { tone: "good" | "bad"; title: string; note: string };

/** What a scanned code means at this stop. */
export function readScan(text: string, travellers: readonly FieldTraveller[], here: ReadonlySet<string>): Result & { bookingId?: string } {
  const code = readBoardingCode(text);
  if (!code) return { tone: "bad", title: "This is not a TripIt pass", note: "Scan the code on the boarding pass." };
  const person = travellers.find((item) => item.code === code);
  if (!person) return { tone: "bad", title: "Not on this trip", note: `${code} is not on the list. Check the trip, then call the office.` };
  if (here.has(person.id)) return { tone: "good", title: person.name, note: "Already on board" };
  return { tone: "good", title: person.name, note: [person.bus, "On board"].filter(Boolean).join(" · "), bookingId: person.id };
}

const SIZE = 640;
/** A pass stays in front of the camera for a moment. The same one is read again only after this. */
const SAME_AGAIN = 3_000;

/** Reads one pass after another with the camera of the phone. Nothing leaves the phone, so it works without signal. */
export function Scanner({ open, onOpenChange, travellers, here, stop, count, onScan }: { open: boolean; onOpenChange: (open: boolean) => void; travellers: readonly FieldTraveller[]; here: ReadonlySet<string>; stop: string; count: number; onScan: (bookingId: string) => void }) {
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={stop}
      description={`${count} of ${travellers.length} on board`}
      footer={
        <Button variant="strong" size="lg" onClick={() => onOpenChange(false)}>
          Done
        </Button>
      }
    >
      {open ? <Camera travellers={travellers} here={here} onScan={onScan} /> : null}
    </Dialog>
  );
}

function Camera({ travellers, here, onScan }: { travellers: readonly FieldTraveller[]; here: ReadonlySet<string>; onScan: (bookingId: string) => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const last = useRef({ text: "", at: 0 });
  const [result, setResult] = useState<Result | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  const onText = useEffectEvent((text: string) => {
    if (text === last.current.text && Date.now() - last.current.at < SAME_AGAIN) return;
    last.current = { text, at: Date.now() };
    const { bookingId, ...next } = readScan(text, travellers, here);
    setResult(next);
    navigator.vibrate?.(next.tone === "good" ? 80 : [80, 60, 80]);
    if (bookingId) onScan(bookingId);
  });

  useEffect(() => {
    let stream: MediaStream | undefined;
    let frame = 0;
    let stopped = false;
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d", { willReadFrequently: true });

    let turn = 0;
    const look = () => {
      frame = requestAnimationFrame(look);
      const source = video.current;
      // Every third frame is fast enough, and the battery has to last a day.
      if (!source || !context || source.readyState < 2 || turn++ % 3) return;
      const scale = Math.min(1, SIZE / Math.max(source.videoWidth, source.videoHeight));
      canvas.width = Math.round(source.videoWidth * scale);
      canvas.height = Math.round(source.videoHeight * scale);
      context.drawImage(source, 0, 0, canvas.width, canvas.height);
      const code = jsQR(context.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height, { inversionAttempts: "attemptBoth" });
      if (code?.data) onText(code.data);
    };

    void (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" }, audio: false });
        if (stopped || !video.current) return stream.getTracks().forEach((track) => track.stop());
        video.current.srcObject = stream;
        await video.current.play();
        look();
      } catch {
        if (!stopped) setProblem("The camera is off. Allow it in the browser, or tap the names in the list.");
      }
    })();
    return () => {
      stopped = true;
      cancelAnimationFrame(frame);
      stream?.getTracks().forEach((track) => track.stop());
    };
  }, []);

  return (
    <div className="flex flex-col gap-4">
      {problem ? (
        <p role="alert" className="rounded-card border border-warning-line bg-warning-bg p-4 text-warning">
          {problem}
        </p>
      ) : (
        <div className="relative aspect-square w-full overflow-hidden rounded-card bg-brand">
          <video ref={video} muted playsInline aria-label="Camera" className="size-full object-cover" />
          <div aria-hidden="true" className="absolute inset-[18%] rounded-dialog border-4 border-primary" />
        </div>
      )}
      <div role="status" className="min-h-19">
        {result ? (
          <div className={cn("flex items-start gap-3 rounded-card border p-4", result.tone === "good" ? "border-success-line bg-success-bg text-success" : "border-danger-line bg-danger-bg text-danger")}>
            {result.tone === "good" ? <CircleCheck aria-hidden="true" className="mt-0.5 size-5 shrink-0" /> : <CircleAlert aria-hidden="true" className="mt-0.5 size-5 shrink-0" />}
            <div className="min-w-0">
              <p className="font-semibold break-words">{result.title}</p>
              <p className="text-sm break-words">{result.note}</p>
            </div>
          </div>
        ) : problem ? null : (
          <p className="text-center text-muted">Hold the code of a boarding pass in the frame.</p>
        )}
      </div>
    </div>
  );
}
