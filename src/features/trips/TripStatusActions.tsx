"use client";

import { useMutation } from "@tanstack/react-query";
import { Ellipsis } from "lucide-react";
import { useState } from "react";
import { Button, ConfirmDialog, Dialog, IconButton, Menu, MenuItem, toast } from "@/components/ui";
import { api, getErrorMessage } from "@/lib/api";
import type { TripAction, TripDetail } from "@/lib/api/schemas/trip";
import { MissingList } from "./MissingList";
import { useTripSaved } from "./useTrip";

type Action = Exclude<TripAction, "edit">;

const COPY: Record<Action, { menu: string; title: string; confirm: string; done: string; description: (trip: TripDetail) => string }> = {
  publish: {
    menu: "Publish",
    title: "Publish this trip?",
    confirm: "Publish",
    done: "Trip published",
    description: ({ visibility }) => (visibility.audience === "public" ? "It goes on the site, and families can book right away." : `It opens for ${visibility.school?.name} with the school code or the private link.`),
  },
  unpublish: {
    menu: "Unpublish",
    title: "Take this trip off the site?",
    confirm: "Unpublish",
    done: "Trip is a draft again",
    description: ({ seatsBooked }) => `Nobody can book it until you publish it again.${seatsBooked ? ` The ${seatsBooked} bookings stay as they are.` : ""}`,
  },
  archive: {
    menu: "Archive",
    title: "Archive this trip?",
    confirm: "Archive",
    done: "Trip archived",
    description: ({ seatsBooked }) => `It leaves the site and moves to Archived, where nobody can change it.${seatsBooked ? ` The ${seatsBooked} bookings stay as they are.` : ""}`,
  },
  restore: { menu: "Restore as a draft", title: "Restore this trip?", confirm: "Restore", done: "Trip restored as a draft", description: () => "It becomes a draft again, so you can change it and publish it." },
};

/** Publish is the yellow action of a draft. The rest is in the menu. The designs show a chip but no control (design 9.5). */
export function TripStatusActions({ trip }: { trip: TripDetail }) {
  const saved = useTripSaved();
  const [open, setOpen] = useState<Action | null>(null);
  const change = useMutation({
    mutationFn: (action: Action) => api.trips.setStatus(trip.id, { version: trip.version, action }),
    onSuccess: (next, action) => {
      saved(next);
      setOpen(null);
      toast.success(COPY[action].done);
    },
    onError: (error) => toast.error(getErrorMessage(error)),
  });
  const others = trip.allowedActions.filter((action): action is Action => action !== "edit" && action !== "publish");
  const isIncomplete = open === "publish" && trip.missing.length > 0;
  return (
    <>
      {trip.allowedActions.includes("publish") ? (
        <Button variant="primary" onClick={() => setOpen("publish")}>
          Publish
        </Button>
      ) : null}
      {others.length ? (
        <Menu
          trigger={
            <IconButton label="More actions" variant="outline" size="md">
              <Ellipsis />
            </IconButton>
          }
        >
          {others.map((action) => (
            <MenuItem key={action} onSelect={() => setOpen(action)}>
              {COPY[action].menu}
            </MenuItem>
          ))}
        </Menu>
      ) : null}
      {isIncomplete ? (
        <Dialog open onOpenChange={(next) => !next && setOpen(null)} title="Not ready to publish yet" description="Finish these first.">
          <MissingList trip={trip} onOpen={() => setOpen(null)} />
        </Dialog>
      ) : open ? (
        <ConfirmDialog
          open
          onOpenChange={(next) => !next && setOpen(null)}
          title={COPY[open].title}
          description={COPY[open].description(trip)}
          confirmLabel={COPY[open].confirm}
          pending={change.isPending}
          onConfirm={() => change.mutate(open)}
        />
      ) : null}
    </>
  );
}
