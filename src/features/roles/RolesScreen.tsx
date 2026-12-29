"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { useQueryState } from "nuqs";
import { useId, useState } from "react";
import { ErrorState, Loading, Skeleton } from "@/components/feedback";
import { SaveError } from "@/components/SaveError";
import { PageBody, PageHeader } from "@/components/shell/PageHeader";
import { UnsavedGuard } from "@/components/UnsavedGuard";
import { Button, Card, CardHeader, Checkbox, ConfirmDialog, Dialog, Input, Select, toast } from "@/components/ui";
import { api, getErrorMessage } from "@/lib/api";
import type { Role, Scope } from "@/lib/api/schemas/admin";
import { FEATURES, togglePermission } from "@/lib/auth/features";
import { cn } from "@/lib/cn";
import { leave } from "@/lib/leave";
import { queryKeys } from "@/lib/query/keys";

const SCOPES: Record<Scope, string> = { all: "Every trip", assigned: "Only trips given to them", school: "Their own school", own: "Their own bookings" };
const people = (count: number) => (count === 1 ? "1 person" : `${count} people`);

export function RolesScreen() {
  const query = useQuery({ queryKey: queryKeys.roles, queryFn: ({ signal }) => api.roles.list(signal), staleTime: 60_000 });
  const [selected, setSelected] = useQueryState("role", { history: "push" });
  const [adding, setAdding] = useState(false);
  const roles = query.data ?? [];
  const role = roles.find((item) => item.id === selected) ?? roles[0];
  const open = (id: string) => leave(() => void setSelected(id));
  return (
    <>
      <PageHeader
        title="Roles"
        description="What each group of people can see and change."
        actions={
          <Button variant="primary" icon={<Plus />} disabled={!query.data} onClick={() => leave(() => setAdding(true))}>
            Add role
          </Button>
        }
      />
      <PageBody>
        {query.isPending ? (
          <Loading>
            <Skeleton className="h-96" />
          </Loading>
        ) : query.isError ? (
          <ErrorState error={query.error} onRetry={() => query.refetch()} what="the roles" />
        ) : role ? (
          <div className="grid items-start gap-x-8 gap-y-5 lg:grid-cols-[15rem_minmax(0,1fr)]">
            <Select className="lg:hidden" label="Role" value={role.id} onChange={(event) => open(event.target.value)} options={roles.map(({ id, name }) => ({ value: id, label: name }))} />
            <ul aria-label="Roles" className="sticky top-6 flex flex-col gap-1 max-lg:hidden">
              {roles.map((item) => (
                <li key={item.id}>
                  <button type="button" aria-current={item === role ? "true" : undefined} onClick={() => open(item.id)} className="w-full rounded-control px-3 py-2 text-left hover:bg-panel aria-[current=true]:bg-subtle">
                    <span className={cn("block", item === role && "font-medium")}>{item.name}</span>
                    <span className="block text-sm text-muted">{people(item.people)}</span>
                  </button>
                </li>
              ))}
            </ul>
            <RoleEditor key={`${role.id}-${role.version}`} role={role} onDeleted={() => void setSelected(null)} />
          </div>
        ) : null}
      </PageBody>
      {adding ? <AddRole roles={roles.filter((item) => item.usesCrm)} onClose={() => setAdding(false)} onAdded={(id) => void setSelected(id)} /> : null}
    </>
  );
}

function RoleEditor({ role, onDeleted }: { role: Role; onDeleted: () => void }) {
  const queryClient = useQueryClient();
  const [draft, setDraft] = useState({ name: role.name, scope: role.scope, permissions: role.permissions });
  const [asking, setAsking] = useState<"save" | "delete" | null>(null);
  const added = draft.permissions.filter((key) => !role.permissions.includes(key));
  const removed = role.permissions.filter((key) => !draft.permissions.includes(key));
  const accessChanged = added.length > 0 || removed.length > 0 || draft.scope !== role.scope;
  const isChanged = accessChanged || draft.name.trim() !== role.name;
  const reload = () => {
    for (const queryKey of [queryKeys.roles, queryKeys.team]) void queryClient.invalidateQueries({ queryKey });
  };
  const save = useMutation({
    mutationFn: () => api.roles.save(role.id, { ...draft, name: draft.name.trim(), version: role.version }),
    onSuccess: (next) => {
      queryClient.setQueryData<Role[]>(queryKeys.roles, (old) => old?.map((item) => (item.id === next.id ? next : item)));
      reload();
      toast.success("Saved");
    },
  });
  const remove = useMutation({
    mutationFn: () => api.roles.remove(role.id),
    onSuccess: () => {
      queryClient.setQueryData<Role[]>(queryKeys.roles, (old) => old?.filter((item) => item.id !== role.id));
      reload();
      toast.success("Role deleted");
      onDeleted();
    },
  });
  const submit = () => (accessChanged && role.people > 0 ? setAsking("save") : save.mutate());
  return (
    <div className="min-w-0">
      <UnsavedGuard when={isChanged && !save.isSuccess} />
      <Card>
        <CardHeader
          title={role.name}
          actions={
            role.isDefault ? null : (
              <Button size="sm" variant="ghost" className="text-danger" onClick={() => setAsking("delete")}>
                Delete role
              </Button>
            )
          }
        />
        <div className="grid gap-4 p-4 sm:grid-cols-2 sm:p-5">
          <Input label="Name" value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} error={draft.name.trim() ? undefined : "Give the role a name"} />
          {role.usesCrm ? <Select label="Trips and bookings they see" value={draft.scope} onChange={(event) => setDraft({ ...draft, scope: event.target.value as Scope })} options={(["all", "assigned"] as const).map((value) => ({ value, label: SCOPES[value] }))} /> : null}
          <p className="text-sm text-muted sm:col-span-2">
            {people(role.people)} with this role.
            {role.isDefault ? " It comes with the system, so it cannot be deleted." : ""}
            {role.usesCrm ? "" : ` They sign in on the website and see ${role.scope === "school" ? "only the trips and bookings of their school" : "only their own bookings"}. They never see the back office, card fees or the audit log.`}
          </p>
        </div>
        {role.usesCrm
          ? FEATURES.map(({ group, features }) => (
              <section key={group} aria-label={group} className="border-t border-line px-4 py-4 sm:px-5">
                <h3 className="mb-1 font-medium">{group}</h3>
                <ul className="divide-y divide-line">
                  {features.map(({ label, toggles }) => (
                    <li key={label} className="grid gap-x-4 gap-y-3 py-3 sm:grid-cols-[14rem_minmax(0,1fr)]">
                      <p className="text-muted">{label}</p>
                      <div role="group" aria-label={label} className="flex flex-wrap gap-x-6 gap-y-3">
                        {toggles.map((toggle) => {
                          const isLocked = role.locked.includes(toggle.key);
                          return <Checkbox key={toggle.key} label={toggle.label} description={isLocked ? "Always on for this role" : undefined} disabled={isLocked} checked={draft.permissions.includes(toggle.key)} onCheckedChange={(on) => setDraft({ ...draft, permissions: togglePermission(draft.permissions, toggle.key, on) })} />;
                        })}
                      </div>
                    </li>
                  ))}
                </ul>
              </section>
            ))
          : null}
      </Card>
      {isChanged ? (
        <div className="sticky bottom-0 z-10 mt-4 flex flex-wrap items-center justify-end gap-3 rounded-card border border-line bg-canvas p-3 shadow-float">
          <p className="min-w-0 flex-1 basis-40 text-sm text-muted">{accessChanged && role.people ? `This changes what ${people(role.people)} can do.` : "Not saved yet."}</p>
          <Button variant="ghost" disabled={save.isPending} onClick={() => { save.reset(); setDraft({ name: role.name, scope: role.scope, permissions: role.permissions }); }}>
            Undo changes
          </Button>
          <Button variant="strong" disabled={!draft.name.trim()} loading={save.isPending} onClick={submit}>
            Save
          </Button>
          <SaveError error={asking ? null : save.error} onReload={reload} />
        </div>
      ) : null}
      <ConfirmDialog
        open={asking === "save"}
        onOpenChange={(open) => !open && !save.isPending && setAsking(null)}
        title={`Change what ${people(role.people)} can do?`}
        description={[added.length ? `${added.length} turned on.` : "", removed.length ? `${removed.length} turned off.` : "", draft.scope !== role.scope ? `They will see: ${SCOPES[draft.scope].toLowerCase()}.` : "", "It takes effect the next time they open a page."].filter(Boolean).join(" ")}
        confirmLabel="Save role"
        pending={save.isPending}
        error={save.isError ? getErrorMessage(save.error) : undefined}
        onConfirm={() => save.mutate(undefined, { onSuccess: () => setAsking(null) })}
      />
      <ConfirmDialog
        open={asking === "delete"}
        onOpenChange={(open) => {
          if (open || remove.isPending) return;
          remove.reset();
          setAsking(null);
        }}
        title={`Delete ${role.name}?`}
        description="This cannot be undone."
        confirmLabel="Delete role"
        danger
        pending={remove.isPending}
        error={remove.isError ? getErrorMessage(remove.error) : undefined}
        onConfirm={() => remove.mutate()}
      />
    </div>
  );
}

function AddRole({ roles, onClose, onAdded }: { roles: Role[]; onClose: () => void; onAdded: (id: string) => void }) {
  const queryClient = useQueryClient();
  const formId = useId();
  const [name, setName] = useState("");
  const [from, setFrom] = useState("");
  const [checked, setChecked] = useState(false);
  const create = useMutation({
    mutationFn: () => {
      const source = roles.find((role) => role.id === from);
      return api.roles.create({ name: name.trim(), scope: source?.scope ?? "all", permissions: source?.permissions ?? [] });
    },
    onSuccess: (role) => {
      queryClient.setQueryData<Role[]>(queryKeys.roles, (old) => old && [...old, role]);
      void queryClient.invalidateQueries({ queryKey: queryKeys.team });
      onAdded(role.id);
      onClose();
    },
  });
  return (
    <Dialog
      open
      onOpenChange={(open) => !open && !create.isPending && onClose()}
      title="Add role"
      footer={
        <>
          <Button disabled={create.isPending} onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form={formId} variant="strong" loading={create.isPending}>
            Add role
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
          if (name.trim()) create.mutate();
        }}
      >
        <Input label="Name" value={name} onChange={(event) => setName(event.target.value)} error={checked && !name.trim() ? "Give the role a name" : undefined} />
        <Select label="Start from" value={from} onChange={(event) => setFrom(event.target.value)} options={[{ value: "", label: "Nothing turned on" }, ...roles.map((role) => ({ value: role.id, label: `A copy of ${role.name}` }))]} />
        <SaveError error={create.error} />
      </form>
    </Dialog>
  );
}
