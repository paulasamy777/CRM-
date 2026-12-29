"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRef, type SyntheticEvent } from "react";
import { ErrorState, Loading, Skeleton } from "@/components/feedback";
import { SettingForm, SettingGroup, SettingRow } from "@/components/settings";
import { Button, Chip, Input, Textarea } from "@/components/ui";
import { api } from "@/lib/api";
import type { Template } from "@/lib/api/schemas/settings";
import { queryKeys } from "@/lib/query/keys";
import { fillTemplate, templateProblem } from "@/lib/template";

const CHANNEL = { whatsapp: "WhatsApp", email: "Email" } as const;

/** MSG-01 and MSG-03: fixed fields, a live preview, and no text the system cannot fill. */
export function Templates() {
  const queryClient = useQueryClient();
  const query = useQuery({ queryKey: queryKeys.settings.templates, queryFn: ({ signal }) => api.settings.templates(signal), staleTime: 60_000 });
  const save = useMutation({
    mutationFn: ({ id, ...input }: { id: string; version: number; subject: string | null; body: string }) => api.settings.saveTemplate(id, input),
    onSuccess: (next) => queryClient.setQueryData<Template[]>(queryKeys.settings.templates, (old) => old?.map((item) => (item.id === next.id ? next : item))),
  });
  if (query.isPending)
    return (
      <Loading>
        <Skeleton className="h-96 max-w-3xl" />
      </Loading>
    );
  if (query.isError) return <ErrorState error={query.error} onRetry={() => query.refetch()} what="the messages" />;
  return (
    <div className="max-w-3xl">
      <SettingGroup title="Messages" description="What families get. Fields in { } are filled in for each family.">
        {query.data.map((template) => (
          <SettingRow
            key={template.id}
            label={template.name}
            value={
              <>
                <Chip className="mb-1.5">{CHANNEL[template.channel]}</Chip>
                <span className="line-clamp-2">{template.subject ?? template.body}</span>
              </>
            }
            detail={template.when}
          >
            <SettingForm
              initial={{ subject: template.subject, body: template.body }}
              check={({ subject, body }) => ({
                subject: subject === null ? undefined : subject.trim() ? (templateProblem(subject, template.fields) ?? undefined) : "Write a subject",
                body: body.trim() ? (templateProblem(body, template.fields) ?? undefined) : "Write the message",
              })}
              onSave={(draft) => save.mutateAsync({ id: template.id, version: template.version, ...draft })}
              onReload={() => query.refetch()}
            >
              {({ draft, set, errors }) => <TemplateFields template={template} draft={draft} set={set} errors={errors} />}
            </SettingForm>
          </SettingRow>
        ))}
      </SettingGroup>
    </div>
  );
}

interface Draft {
  subject: string | null;
  body: string;
}

function TemplateFields({ template, draft, set, errors }: { template: Template; draft: Draft; set: (patch: Partial<Draft>) => void; errors: Partial<Record<keyof Draft, string>> }) {
  const { fields, channel } = template;
  const box = useRef<HTMLDivElement>(null);
  /** The field goes where the cursor was, in the subject or the message. */
  const last = useRef<{ name: "subject" | "body"; at: number }>({ name: "body", at: draft.body.length });
  const insert = (key: string) => {
    const { name, at } = last.current;
    const text = draft[name] ?? "";
    const token = `{${key}}`;
    set({ [name]: text.slice(0, at) + token + text.slice(at) });
    const next = at + token.length;
    last.current = { name, at: next };
    requestAnimationFrame(() => {
      const control = box.current?.querySelector<HTMLInputElement | HTMLTextAreaElement>(`[name=${name}]`);
      control?.focus();
      control?.setSelectionRange(next, next);
    });
  };
  const remember = (event: SyntheticEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    last.current = { name: event.currentTarget.name as "subject" | "body", at: event.currentTarget.selectionStart ?? 0 };
  };
  // Problems show while typing here, because the preview is right below.
  const problem = (text: string | null) => (text ? (templateProblem(text, fields) ?? undefined) : undefined);
  return (
    <div ref={box} className="flex flex-col gap-4">
      {draft.subject !== null ? <Input label="Subject" name="subject" onSelect={remember} value={draft.subject} onChange={(event) => set({ subject: event.target.value })} error={errors.subject ?? problem(draft.subject)} /> : null}
      <Textarea label="Message" rows={channel === "email" ? 8 : 5} name="body" onSelect={remember} value={draft.body} onChange={(event) => set({ body: event.target.value })} error={errors.body ?? problem(draft.body)} />
      <div role="group" aria-label="Add a field">
        <p className="mb-2 text-sm text-muted">Add a field</p>
        <div className="flex flex-wrap gap-2">
          {fields.map(({ key, label }) => (
            <Button key={key} size="sm" onClick={() => insert(key)}>
              {label}
            </Button>
          ))}
        </div>
      </div>
      <section aria-label="Preview" className="rounded-control border border-line bg-canvas p-4">
        <p className="mb-2 text-sm text-muted">Preview, with sample details</p>
        {draft.subject !== null ? <p className="mb-2 font-medium break-words">{fillTemplate(draft.subject, fields)}</p> : null}
        <p className="break-words whitespace-pre-wrap">{fillTemplate(draft.body, fields)}</p>
      </section>
    </div>
  );
}
