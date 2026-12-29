"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ImagePlus } from "lucide-react";
import { parseAsStringLiteral, useQueryState } from "nuqs";
import { useRef } from "react";
import { ErrorState, Loading, Skeleton } from "@/components/feedback";
import { PhotoGrid } from "@/components/PhotoGrid";
import { SettingForm, SettingGroup, SettingRow, SettingsPage, SettingSwitch } from "@/components/settings";
import { Button, Input, Segmented, Textarea, toast } from "@/components/ui";
import { api, getErrorMessage } from "@/lib/api";
import { FAQ_TABS, type ContentPatch, type SiteContent } from "@/lib/api/schemas/content";
import type { Photo } from "@/lib/api/schemas/trip";
import { formatPhone, parseEgyptianMobile } from "@/lib/phone";
import { goodPhotos, PHOTO_RULE, PHOTO_TYPES } from "@/lib/photos";
import { queryKeys } from "@/lib/query/keys";
import { ItemList } from "./ItemList";
import type { ContentSection } from "./sections";

const isWebLink = (text: string) => URL.canParse(text) && new URL(text).protocol === "https:";
const need = (text: string, message: string) => (text.trim() ? undefined : message);

interface SectionProps {
  content: SiteContent;
  save: (patch: ContentPatch) => Promise<unknown>;
  reload: () => void;
}

export function ContentScreen({ section }: { section: ContentSection }) {
  const queryClient = useQueryClient();
  const query = useQuery({ queryKey: queryKeys.content, queryFn: ({ signal }) => api.content.get(signal), staleTime: 60_000 });
  const save = useMutation({
    mutationFn: ({ version, patch }: { version: number; patch: ContentPatch }) => api.content.save({ ...patch, version }),
    onSuccess: (next) => queryClient.setQueryData(queryKeys.content, next),
  });
  if (query.isPending)
    return (
      <Loading>
        <Skeleton className="h-96 max-w-3xl" />
      </Loading>
    );
  if (query.isError) return <ErrorState error={query.error} onRetry={() => query.refetch()} what="the website content" />;
  const Section = SECTIONS[section];
  return (
    <div className="max-w-3xl">
      <Section content={query.data} save={(patch) => save.mutateAsync({ version: query.data.version, patch })} reload={() => query.refetch()} />
    </div>
  );
}

function Gallery({ content, save }: SectionProps) {
  return <PhotoGrid photos={content.gallery} description="From the road, on the home page. The site leaves out photos without a description." empty="No photos yet, so the site leaves this part out." onUpload={api.content.uploadPhoto} onSave={(gallery) => save({ gallery })} />;
}

function Films({ content, save }: SectionProps) {
  return (
    <ItemList
      title="Trip films"
      description="On the home page, in this order."
      noun="film"
      items={content.films}
      blank={{ title: "", url: "", thumbnail: { id: "", url: "", alt: "" } }}
      labelOf={(film) => film.title}
      check={(film) => ({
        title: need(film.title, "Write a title"),
        url: isWebLink(film.url) ? undefined : "Paste a link that starts with https://",
        thumbnail: film.thumbnail.url ? need(film.thumbnail.alt, "Describe the photo") : "Add a photo",
      })}
      onSave={(films) => save({ films })}
      renderItem={(film) => (
        <div className="flex items-center gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={film.thumbnail.url} alt="" className="aspect-[4/3] w-16 shrink-0 rounded-lg object-cover" />
          <div className="min-w-0">
            <p className="font-medium break-words">{film.title}</p>
            <a href={film.url} target="_blank" rel="noopener noreferrer" className="block truncate text-sm text-muted hover:underline">
              {film.url.replace(/^https:\/\/(www\.)?/, "")}
            </a>
          </div>
        </div>
      )}
      renderFields={({ draft, set, errors }) => (
        <>
          <Input label="Title" value={draft.title} onChange={(event) => set({ title: event.target.value })} error={errors.title} />
          <Input label="Link" type="url" hint="Where the film opens, such as an Instagram post." value={draft.url} onChange={(event) => set({ url: event.target.value.trim() })} error={errors.url} />
          <PhotoField photo={draft.thumbnail} onChange={(thumbnail) => set({ thumbnail })} error={errors.thumbnail} />
        </>
      )}
    />
  );
}

function PhotoField({ photo, onChange, error }: { photo: Photo; onChange: (photo: Photo) => void; error?: string }) {
  const input = useRef<HTMLInputElement>(null);
  const upload = useMutation({ mutationFn: api.content.uploadPhoto, onSuccess: (next) => onChange({ ...next, alt: photo.alt }), onError: (reason) => toast.error(getErrorMessage(reason)) });
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-4">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {photo.url ? <img src={photo.url} alt="" className="aspect-[4/3] w-28 rounded-control object-cover" /> : null}
        <input
          ref={input}
          type="file"
          hidden
          accept={PHOTO_TYPES.join(",")}
          aria-label="Photo file"
          onChange={(event) => {
            const files = [...(event.target.files ?? [])];
            event.target.value = "";
            const [file] = goodPhotos(files);
            if (file) upload.mutate(file);
            else if (files.length) toast.error(PHOTO_RULE);
          }}
        />
        <Button icon={<ImagePlus />} loading={upload.isPending} onClick={() => input.current?.click()}>
          {photo.url ? "Change photo" : "Add photo"}
        </Button>
      </div>
      <Input label="Photo description" hint="Read out to people who cannot see the photo." value={photo.alt} onChange={(event) => onChange({ ...photo, alt: event.target.value })} error={error} />
    </div>
  );
}

function Stats({ content, save }: SectionProps) {
  return (
    <ItemList
      title="Home numbers"
      description="Keep them true. Families and schools read them first."
      noun="number"
      items={content.stats}
      blank={{ value: "", label: "" }}
      labelOf={(stat) => `${stat.value} ${stat.label}`}
      check={(stat) => ({ value: need(stat.value, "Write the number"), label: need(stat.label, "Say what it counts") })}
      onSave={(stats) => save({ stats })}
      renderItem={(stat) => (
        <p>
          <span className="font-medium tabular-nums">{stat.value}</span> {stat.label}
        </p>
      )}
      renderFields={({ draft, set, errors }) => (
        <>
          <Input label="Number" hint="As it shows on the site, for example 4,800." value={draft.value} onChange={(event) => set({ value: event.target.value })} error={errors.value} />
          <Input label="What it counts" value={draft.label} onChange={(event) => set({ label: event.target.value })} error={errors.label} />
        </>
      )}
    />
  );
}

function Partners({ content, save }: SectionProps) {
  return (
    <ItemList
      title="Partner schools"
      description="Names on the home page. They are not linked to the Schools list, so a school shows here only if you add it."
      noun="school"
      items={content.partners}
      blank={{ name: "" }}
      labelOf={(school) => school.name}
      check={(school) => ({ name: need(school.name, "Write the name") })}
      onSave={(partners) => save({ partners })}
      renderItem={(school) => <p className="font-medium break-words">{school.name}</p>}
      renderFields={({ draft, set, errors }) => <Input label="School name" value={draft.name} onChange={(event) => set({ name: event.target.value })} error={errors.name} />}
    />
  );
}

const TAB_LABELS = { parents: "Parents", schools: "Schools", students: "Students" } as const;

function Faq({ content, save }: SectionProps) {
  const [tab, setTab] = useQueryState("tab", parseAsStringLiteral(FAQ_TABS).withDefault("parents"));
  return (
    <div className="flex flex-col items-start gap-5 [&>section]:w-full">
      <Segmented label="Who it is for" value={tab} onValueChange={(next) => void setTab(next)} options={FAQ_TABS.map((value) => ({ value, label: TAB_LABELS[value] }))} />
      <ItemList
        key={tab}
        title={`Questions from ${TAB_LABELS[tab].toLowerCase()}`}
        description="On the FAQ page, in this order."
        noun="question"
        items={content.faq[tab]}
        blank={{ question: "", answer: "" }}
        labelOf={(entry) => entry.question}
        check={(entry) => ({ question: need(entry.question, "Write the question"), answer: need(entry.answer, "Write the answer") })}
        onSave={(entries) => save({ faq: { ...content.faq, [tab]: entries } })}
        renderItem={(entry) => (
          <>
            <p className="font-medium break-words">{entry.question}</p>
            <p className="line-clamp-2 text-sm text-muted">{entry.answer}</p>
          </>
        )}
        renderFields={({ draft, set, errors }) => (
          <>
            <Input label="Question" value={draft.question} onChange={(event) => set({ question: event.target.value })} error={errors.question} />
            <Textarea label="Answer" rows={6} value={draft.answer} onChange={(event) => set({ answer: event.target.value })} error={errors.answer} />
          </>
        )}
      />
    </div>
  );
}

type Contact = SiteContent["contact"];
type ContactText = Exclude<keyof Contact, "online" | "line">;
const mobile = { type: "tel", clean: parseEgyptianMobile, show: formatPhone, problem: "Enter an Egyptian mobile number, such as 0100 123 4567" };
const link = { type: "url", clean: (text: string) => (isWebLink(text) ? text : null), show: (text: string) => text, problem: "Paste a link that starts with https://" };
const DETAILS: { key: ContactText; label: string; type: string; clean: (text: string) => string | null; show: (text: string) => string; problem: string }[] = [
  { key: "whatsapp", label: "WhatsApp", ...mobile },
  { key: "phone", label: "Phone", ...mobile },
  { key: "email", label: "Email", type: "email", clean: (text) => (/^\S+@\S+\.\S+$/.test(text) ? text : null), show: (text) => text, problem: "Write an email, such as name@example.com" },
  { key: "instagram", label: "Instagram", ...link },
  { key: "tiktok", label: "TikTok", ...link },
];

function ContactSection({ content, save, reload }: SectionProps) {
  const { contact } = content;
  const store = (patch: Partial<Contact>) => save({ contact: { ...contact, ...patch } });
  return (
    <SettingsPage>
      <SettingGroup title="Status line" description="At the top of the Contact page.">
        <SettingSwitch label="Planners" checked={contact.online} value={contact.online ? "Online" : "Offline"} onChange={(online) => store({ online })} />
        <SettingRow label="Hours" value={contact.line}>
          <SettingForm initial={{ line: contact.line }} check={({ line }) => ({ line: need(line, "Say when planners answer") })} onSave={({ line }) => store({ line: line.trim() })} onReload={reload}>
            {({ draft, set, errors }) => <Input label="Hours" hideLabel value={draft.line} onChange={(event) => set({ line: event.target.value })} error={errors.line} />}
          </SettingForm>
        </SettingRow>
      </SettingGroup>
      <SettingGroup title="Contact details" description="The site leaves out what is empty.">
        {DETAILS.map(({ key, label, type, clean, show, problem }) => {
          const value = contact[key];
          return (
            <SettingRow key={key} label={label} value={value ? show(value) : null}>
              <SettingForm
                initial={{ text: value ? show(value) : "" }}
                check={({ text }) => ({ text: text.trim() && !clean(text.trim()) ? problem : undefined })}
                onSave={({ text }) => store({ [key]: text.trim() ? clean(text.trim()) : null })}
                onReload={reload}
              >
                {({ draft, set, errors }) => <Input label={label} hideLabel type={type} value={draft.text} onChange={(event) => set({ text: event.target.value })} error={errors.text} />}
              </SettingForm>
            </SettingRow>
          );
        })}
      </SettingGroup>
    </SettingsPage>
  );
}

const SECTIONS = { gallery: Gallery, films: Films, stats: Stats, partners: Partners, faq: Faq, contact: ContactSection } as const satisfies Record<ContentSection, (props: SectionProps) => React.ReactNode>;
