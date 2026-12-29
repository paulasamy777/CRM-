"use client";

import { useMutation } from "@tanstack/react-query";
import { useId, useState } from "react";
import { SaveError } from "@/components/SaveError";
import { Button, Checkbox, Dialog, Input, Select, toast } from "@/components/ui";
import { api } from "@/lib/api";
import type { Member, Team } from "@/lib/api/schemas/admin";
import { formatDateRange } from "@/lib/dates";
import { useTeamChanged } from "./TeamScreen";

const EMAIL = /^\S+@\S+\.\S+$/;

export function MemberDialog({ member, team, onClose }: { member: Member | null; team: Team; onClose: () => void }) {
  const [draft, setDraft] = useState({ name: member?.name ?? "", email: member?.email ?? "", roleId: member?.role.id ?? "", tripIds: member?.trips.map((trip) => trip.id) ?? [] });
  const [checked, setChecked] = useState(false);
  const formId = useId();
  const changed = useTeamChanged();
  const role = team.roles.find((item) => item.id === draft.roleId);
  const errors = {
    name: draft.name.trim() ? undefined : "Write the name",
    email: member || EMAIL.test(draft.email.trim()) ? undefined : "Write an email, such as name@example.com",
    roleId: role ? undefined : "Pick a role",
  };
  const show: Partial<typeof errors> = checked ? errors : {};
  const save = useMutation({
    mutationFn: () => {
      // Someone whose role sees every trip can still run one, so those trips stay theirs.
      const input = { name: draft.name.trim(), roleId: draft.roleId, tripIds: draft.tripIds };
      return member ? api.team.save(member.id, { ...input, version: member.version }) : api.team.invite({ ...input, email: draft.email.trim() });
    },
    onSuccess: (next) => {
      changed();
      toast.success(member ? "Saved" : `Invitation sent to ${next.email}`);
      onClose();
    },
  });
  return (
    <Dialog
      open
      onOpenChange={(open) => !open && !save.isPending && onClose()}
      title={member ? member.name : "Invite someone"}
      description={member ? member.email : "They get an email with a link to set a password."}
      footer={
        <>
          <Button disabled={save.isPending} onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form={formId} variant="strong" loading={save.isPending}>
            {member ? "Save" : "Send invitation"}
          </Button>
        </>
      }
    >
      <form
        id={formId}
        noValidate
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          setChecked(true);
          if (!Object.values(errors).some(Boolean)) save.mutate();
        }}
      >
        <Input label="Name" value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} error={show.name} />
        {member ? null : <Input label="Email" type="email" value={draft.email} onChange={(event) => setDraft({ ...draft, email: event.target.value })} error={show.email} />}
        <Select label="Role" value={draft.roleId} onChange={(event) => setDraft({ ...draft, roleId: event.target.value })} error={show.roleId} options={[...(member ? [] : [{ value: "", label: "Pick a role" }]), ...team.roles.map(({ id, name }) => ({ value: id, label: name }))]} />
        {role?.scope === "assigned" ? (
          <fieldset>
            <legend className="font-medium">Trips</legend>
            <p className="mb-3 text-sm text-muted">They only see these. A trip has one manager, so picking it here moves it to them.</p>
            <div className="flex flex-col gap-3">
              {team.trips.map((trip) => {
                const other = trip.manager && trip.manager.id !== member?.id ? trip.manager.name : null;
                return (
                  <Checkbox
                    key={trip.id}
                    label={trip.name}
                    description={[formatDateRange(trip.startDate, trip.endDate), other && `now with ${other}`].filter(Boolean).join(", ")}
                    checked={draft.tripIds.includes(trip.id)}
                    onCheckedChange={(on) => setDraft({ ...draft, tripIds: on ? [...draft.tripIds, trip.id] : draft.tripIds.filter((id) => id !== trip.id) })}
                  />
                );
              })}
            </div>
          </fieldset>
        ) : null}
        <SaveError error={save.error} />
      </form>
    </Dialog>
  );
}
