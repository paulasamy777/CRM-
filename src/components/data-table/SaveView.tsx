"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { EllipsisVertical, Plus } from "lucide-react";
import { useState } from "react";
import { Button, ConfirmDialog, Dialog, IconButton, Input, Menu, MenuItem, toast } from "@/components/ui";
import { api, getErrorMessage } from "@/lib/api";
import type { SavedView, SavedViewInput } from "@/lib/api/schemas/saved-view";
import type { TableLayout } from "@/lib/api/schemas/session";
import { queryKeys } from "@/lib/query/keys";
import type { ListState } from "./useListState";

const NONE: SavedView[] = [];

export function useSavedViews(table: string, list: ListState) {
  const queryClient = useQueryClient();
  const queryKey = queryKeys.savedViews(table);
  const views = useQuery({ queryKey, queryFn: ({ signal }) => api.savedViews.list(table, signal), staleTime: 300_000 }).data ?? NONE;
  const active = views.find((view) => view.id === list.saved);

  const put = (saved: SavedView) =>
    queryClient.setQueryData<SavedView[]>(queryKey, (current = NONE) =>
      current.some((view) => view.id === saved.id) ? current.map((view) => (view.id === saved.id ? saved : view)) : [...current, saved],
    );
  const onError = (error: unknown) => toast.error(getErrorMessage(error));

  const create = useMutation({
    mutationFn: (input: Pick<SavedViewInput, "name" | "layout">) => api.savedViews.create({ ...input, table, query: list.query }),
    onSuccess: (view) => {
      put(view);
      list.openSaved(view);
    },
  });
  const update = useMutation({
    mutationFn: ({ id, ...input }: { id: string; query?: string; layout?: TableLayout | null }) => api.savedViews.update(id, input),
    onMutate: ({ id, ...input }) => {
      const before = views.find((view) => view.id === id);
      if (before) put({ ...before, ...input });
      return { before };
    },
    onError: (error, _input, context) => {
      if (context?.before) put(context.before);
      onError(error);
    },
  });
  const remove = useMutation({
    mutationFn: (id: string) => api.savedViews.remove(id),
    onSuccess: (_result, id) => {
      queryClient.setQueryData<SavedView[]>(queryKey, (current = NONE) => current.filter((view) => view.id !== id));
      list.setView("");
    },
    onError,
  });
  return { views, active, create, update, remove };
}
export type SavedViewsState = ReturnType<typeof useSavedViews>;

/** "Save view" on a built-in view, and a small menu on a saved one. Built-in views cannot be deleted. */
export function SaveView({ saved, list, layout }: { saved: SavedViewsState; list: ListState; layout: TableLayout | null }) {
  const [naming, setNaming] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [name, setName] = useState("");
  const { active, create, update, remove } = saved;

  if (active) {
    return (
      <>
        <Menu
          align="start"
          trigger={
            <IconButton label={`Options for ${active.name}`} className="self-center text-muted">
              <EllipsisVertical />
            </IconButton>
          }
        >
          <MenuItem disabled={active.query === list.query} onSelect={() => update.mutate({ id: active.id, query: list.query })}>
            Save changes to this view
          </MenuItem>
          <MenuItem danger onSelect={() => setDeleting(true)}>
            Delete view
          </MenuItem>
        </Menu>
        <ConfirmDialog
          open={deleting}
          onOpenChange={setDeleting}
          title={`Delete “${active.name}”?`}
          description="Only the view goes away. The bookings or requests in it stay as they are."
          confirmLabel="Delete view"
          danger
          pending={remove.isPending}
          onConfirm={() => remove.mutate(active.id, { onSuccess: () => setDeleting(false) })}
        />
      </>
    );
  }
  return (
    <>
      <Button
        variant="ghost"
        size="sm"
        icon={<Plus />}
        className="self-center font-normal text-muted"
        onClick={() => {
          setName("");
          create.reset();
          setNaming(true);
        }}
      >
        Save view
      </Button>
      <Dialog
        open={naming}
        onOpenChange={setNaming}
        size="sm"
        title="Save this view"
        description="Keeps the search, filters, sorting and columns you see now."
        footer={
          <>
            <Button onClick={() => setNaming(false)}>Cancel</Button>
            <Button variant="strong" type="submit" form="save-view" loading={create.isPending} disabled={!name.trim()}>
              Save view
            </Button>
          </>
        }
      >
        <form
          id="save-view"
          onSubmit={(event) => {
            event.preventDefault();
            create.mutate({ name: name.trim(), layout }, { onSuccess: () => setNaming(false) });
          }}
        >
          <Input
            label="Name"
            value={name}
            maxLength={40}
            placeholder="Overdue, Riverside"
            onChange={(event) => setName(event.target.value)}
            error={create.isError ? getErrorMessage(create.error) : undefined}
          />
        </form>
      </Dialog>
    </>
  );
}
