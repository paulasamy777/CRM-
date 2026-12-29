"use client";

import { Button, Dialog } from "@/components/ui";
import type { Board, BoardTraveller } from "@/lib/api/schemas/logistics";

export function SeatDialog({ board, traveller, onPick, onClose }: { board: Board; traveller: BoardTraveller; onPick: (seat: number) => void; onClose: () => void }) {
  const unit = board.units.find((item) => item.id === traveller.unitId);
  if (!unit) return null;
  const takenBy = new Map(board.travellers.filter((item) => item.unitId === unit.id && item.seat).map((item) => [item.seat, item.name]));
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()} title={`Seat for ${traveller.name}`} description={`${unit.name}. Pick a free seat.`}>
      <ul className="grid grid-cols-4 gap-2 sm:grid-cols-6">
        {Array.from({ length: unit.capacity }, (_, index) => index + 1).map((seat) => {
          const name = takenBy.get(seat);
          return (
            <li key={seat}>
              <Button className="w-full px-0 tabular-nums" disabled={Boolean(name)} aria-label={name ? `Seat ${seat}, ${name}` : `Seat ${seat}`} onClick={() => onPick(seat)}>
                {seat}
              </Button>
            </li>
          );
        })}
      </ul>
    </Dialog>
  );
}
