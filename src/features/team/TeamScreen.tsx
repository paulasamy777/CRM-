"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { MoreHorizontal, Plus } from "lucide-react";
import { useState } from "react";
import { ErrorState, Loading, Skeleton } from "@/components/feedback";
import { PageBody, PageHeader } from "@/components/shell/PageHeader";
import { StatusChip } from "@/components/status/StatusChip";
import { Button, Card, ConfirmDialog, IconButton, Menu, MenuItem, toast } from "@/components/ui";
import { api, getErrorMessage } from "@/lib/api";
import type { Member, Team } from "@/lib/api/schemas/admin";
import { formatRelative } from "@/lib/dates";
import { queryKeys } from "@/lib/query/keys";
import { MemberDialog } from "./MemberDialog";

const COLUMNS = "lg:grid lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1.3fr)_8rem_8rem_2.5rem] lg:items-center lg:gap-x-4";

export function TeamScreen() {
  const query = useQuery({ queryKey: queryKeys.team, queryFn: ({ signal }) => api.team.get(signal), staleTime: 60_000 });
  const [open, setOpen] = useState<Member | "new" | null>(null);
  return (
    <>
      <PageHeader
        title="Team"
        description="Everyone who can sign in to the back office."
        actions={
          <Button variant="primary" icon={<Plus />} disabled={!query.data} onClick={() => setOpen("new")}>
            Invite someone
          </Button>
        }
      />
      <PageBody>
        {query.isPending ? (
          <Loading>
            <Skeleton className="h-96" />
          </Loading>
        ) : query.isError ? (
          <ErrorState error={query.error} onRetry={() => query.refetch()} what="the team" />
        ) : (
          <>
            <Members team={query.data} onEdit={setOpen} />
            {open ? <MemberDialog member={open === "new" ? null : open} team={query.data} onClose={() => setOpen(null)} /> : null}
          </>
        )}
      </PageBody>
    </>
  );
}

/** Reloads the team and what depends on it: trip managers, request owners and role counts. */
export function useTeamChanged() {
  const queryClient = useQueryClient();
  return () => {
    for (const queryKey of [queryKeys.team, queryKeys.roles, queryKeys.trips.all, queryKeys.requests.all, queryKeys.audit.people]) void queryClient.invalidateQueries({ queryKey });
  };
}

function Members({ team, onEdit }: { team: Team; onEdit: (member: Member) => void }) {
  const changed = useTeamChanged();
  const [leaving, setLeaving] = useState<Member | null>(null);
  const setActive = useMutation({
    mutationFn: ({ member, active }: { member: Member; active: boolean }) => api.team.setActive(member.id, { version: member.version, active }),
    onSuccess: (member) => {
      changed();
      setLeaving(null);
      toast.success(member.status === "inactive" ? `${member.name} can no longer sign in` : `${member.name} can sign in again`);
    },
  });
  const resend = useMutation({ mutationFn: (member: Member) => api.team.resendInvite(member.id), onSuccess: (_, member) => toast.success(`Invitation sent to ${member.email}`), onError: (error) => toast.error(getErrorMessage(error)) });
  return (
    <Card>
      <div aria-hidden="true" className={`hidden border-b border-line px-5 py-3 text-sm text-muted ${COLUMNS}`}>
        <span>Name</span>
        <span>Role</span>
        <span>Status</span>
        <span>Last seen</span>
      </div>
      <ul aria-label="Team" className="divide-y divide-line">
        {team.members.map((member) => (
          <li key={member.id} className={`relative px-4 py-3 sm:px-5 ${COLUMNS}`}>
            <div className="min-w-0 max-lg:pr-12">
              <p className="font-medium break-words">
                {member.name}
                {member.isYou ? <span className="font-normal text-muted"> (you)</span> : null}
              </p>
              <p className="text-sm break-words text-muted">{member.email}</p>
            </div>
            <div className="min-w-0 max-lg:mt-1.5">
              <p>{member.role.name}</p>
              {member.scope === "assigned" && member.status !== "inactive" ? <p className="text-sm text-muted">{member.trips.length ? member.trips.map((trip) => trip.name).join(", ") : "No trips yet"}</p> : null}
            </div>
            <div className="max-lg:mt-2">
              <StatusChip kind="member" status={member.status} />
            </div>
            <p className="text-sm text-muted max-lg:mt-1.5">
              <span className="lg:sr-only">Last seen: </span>
              {member.lastSeenAt ? formatRelative(member.lastSeenAt) : "Never"}
            </p>
            <div className="max-lg:absolute max-lg:top-2 max-lg:right-2">
              <Menu
                trigger={
                  <IconButton variant="ghost" label={`Actions for ${member.name}`}>
                    <MoreHorizontal />
                  </IconButton>
                }
              >
                <MenuItem onSelect={() => onEdit(member)}>Edit</MenuItem>
                {member.status === "invited" ? <MenuItem onSelect={() => resend.mutate(member)}>Send the invitation again</MenuItem> : null}
                {member.status === "inactive" ? (
                  <MenuItem onSelect={() => setActive.mutate({ member, active: true }, { onError: (error) => toast.error(getErrorMessage(error)) })}>Give access back</MenuItem>
                ) : (
                  <MenuItem danger disabled={member.keepReason !== null} onSelect={() => setLeaving(member)}>
                    <span>
                      Take away access
                      {member.keepReason ? <span className="block text-sm text-muted">{member.keepReason}</span> : null}
                    </span>
                  </MenuItem>
                )}
              </Menu>
            </div>
          </li>
        ))}
      </ul>
      {leaving ? (
        <ConfirmDialog
          open
          onOpenChange={(open) => {
            if (open) return;
            setActive.reset();
            setLeaving(null);
          }}
          title={`Take away the access of ${leaving.name}?`}
          description={`They are signed out everywhere and cannot sign in. What they did stays in the audit log.${leaving.trips.length ? ` They still run ${leaving.trips.map((trip) => trip.name).join(", ")}, so pick someone else there.` : ""}`}
          confirmLabel="Take away access"
          danger
          pending={setActive.isPending}
          error={setActive.isError ? getErrorMessage(setActive.error) : undefined}
          onConfirm={() => setActive.mutate({ member: leaving, active: false })}
        />
      ) : null}
    </Card>
  );
}
