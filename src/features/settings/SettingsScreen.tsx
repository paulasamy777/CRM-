"use client";

import type { ReactNode } from "react";
import { ErrorState, Loading, Skeleton } from "@/components/feedback";
import { SettingForm, SettingGroup, SettingRow, SettingsPage, SettingSwitch } from "@/components/settings";
import { Input, NumberInput, Textarea } from "@/components/ui";
import type { Settings } from "@/lib/api/schemas/settings";
import { AgencyTerms } from "./AgencyTerms";
import { EstimateRules } from "./EstimateRules";
import { Templates } from "./Templates";
import { describeDays, parseDays, type SettingsSection } from "./sections";
import { useSaveSettings, useSettings } from "./useSettings";

const EMAIL = /^\S+@\S+\.\S+$/;
const hours = (count: number) => (count === 1 ? "1 hour" : `${count} hours`);
const toEmails = (text: string) => [...new Set(text.split(/[\s,;]+/).filter(Boolean))];

interface SectionProps {
  settings: Settings;
  reload: () => void;
}

export function SettingsScreen({ section }: { section: SettingsSection }) {
  switch (section) {
    case "general":
      return <WithSettings>{(props) => <General {...props} />}</WithSettings>;
    case "payments":
      return <WithSettings>{(props) => <Payments {...props} />}</WithSettings>;
    case "documents":
      return (
        <SettingsPage>
          <WithSettings>{(props) => <Documents {...props} />}</WithSettings>
          <div className="max-w-3xl">
            <AgencyTerms />
          </div>
        </SettingsPage>
      );
    case "messages":
      return (
        <SettingsPage>
          <WithSettings>{(props) => <Reminders {...props} />}</WithSettings>
          <Templates />
        </SettingsPage>
      );
    case "estimate-rules":
      return <EstimateRules />;
  }
}

function WithSettings({ children }: { children: (props: SectionProps) => ReactNode }) {
  const query = useSettings();
  if (query.isPending)
    return (
      <Loading>
        <Skeleton className="h-64 max-w-3xl" />
      </Loading>
    );
  if (query.isError) return <ErrorState error={query.error} onRetry={() => query.refetch()} what="the settings" />;
  return <div className="max-w-3xl">{children({ settings: query.data, reload: () => query.refetch() })}</div>;
}

function General({ settings, reload }: SectionProps) {
  const save = useSaveSettings(settings.version);
  return (
    <SettingsPage>
      <SettingGroup title="Trip requests" description="From Plan a school trip on the site.">
        <SettingRow label="New requests go to" value={settings.requestEmails.join("\n")}>
          <SettingForm
            initial={{ text: settings.requestEmails.join("\n") }}
            check={({ text }) => {
              const emails = toEmails(text);
              const bad = emails.find((email) => !EMAIL.test(email));
              return { text: !emails.length ? "Someone has to get new requests" : bad ? `${bad} is not an email` : undefined };
            }}
            onSave={({ text }) => save({ requestEmails: toEmails(text) })}
            onReload={reload}
          >
            {({ draft, set, errors }) => <Textarea label="Emails" hideLabel rows={4} hint="One email per line." value={draft.text} onChange={(event) => set({ text: event.target.value })} error={errors.text} />}
          </SettingForm>
        </SettingRow>
      </SettingGroup>
    </SettingsPage>
  );
}

const METHODS = [
  { key: "card", label: "Card", detail: "Families pay on the site, through Paymob" },
  { key: "instapay", label: "InstaPay", detail: "Staff record it after the family sends a receipt" },
  { key: "cash", label: "Cash", detail: "Staff record it" },
] as const;

function Payments({ settings, reload }: SectionProps) {
  const { methods, holdHours } = settings.payments;
  const save = useSaveSettings(settings.version);
  const on = Object.values(methods).filter(Boolean).length;
  return (
    <SettingsPage>
      <SettingGroup title="Ways to pay" description="For new payments on every trip.">
        {METHODS.map(({ key, label, detail }) => (
          <SettingSwitch key={key} label={label} checked={methods[key]} disabled={methods[key] && on === 1} detail={methods[key] && on === 1 ? "At least one way to pay stays on" : detail} onChange={(value) => save({ payments: { methods: { ...methods, [key]: value }, holdHours } })} />
        ))}
      </SettingGroup>
      <SettingGroup title="Holds" description="How long a seat waits for the first payment. Bookings that are already held keep their time.">
        {(["card", "cash"] as const).map((key) => {
          const label = key === "card" ? "Paying by card" : "Paying by InstaPay or cash";
          return (
            <SettingRow key={key} label={label} value={hours(holdHours[key])}>
              <SettingForm<{ value: number | null }>
                initial={{ value: holdHours[key] }}
                check={({ value }) => ({ value: value && value <= 336 ? undefined : "Enter 1 to 336 hours (2 weeks)" })}
                onSave={({ value }) => save({ payments: { methods, holdHours: { ...holdHours, [key]: value! } } })}
                onReload={reload}
              >
                {({ draft, set, errors }) => <NumberInput label={label} hideLabel suffix="hours" className="max-w-48" value={draft.value} onValueChange={(value) => set({ value })} error={errors.value} />}
              </SettingForm>
            </SettingRow>
          );
        })}
      </SettingGroup>
    </SettingsPage>
  );
}

function Reminders({ settings, reload }: SectionProps) {
  const { reminders } = settings;
  const save = useSaveSettings(settings.version);
  const days = (key: "installmentDays" | "documentDays", label: string, detail: string) => (
    <SettingRow label={label} value={describeDays(reminders[key])} empty="No reminders" detail={detail}>
      <SettingForm
        initial={{ text: reminders[key].join(", ") }}
        check={({ text }) => ({ text: parseDays(text) ? undefined : "Use numbers from 1 to 90, such as 7, 1" })}
        note="Leave it empty to send none."
        onSave={({ text }) => save({ reminders: { ...reminders, [key]: parseDays(text)! } })}
        onReload={reload}
      >
        {({ draft, set, errors }) => <Input label="Days before" hint="Separate them with commas." className="max-w-72" autoComplete="off" value={draft.text} onChange={(event) => set({ text: event.target.value })} error={errors.text} />}
      </SettingForm>
    </SettingRow>
  );
  return (
    <SettingGroup title="Automatic reminders">
      {days("installmentDays", "Installments", "Before the due date")}
      <SettingSwitch label="Overdue installments" checked={reminders.installmentOverdue} value={reminders.installmentOverdue ? "Once, the day after the due date" : "Off"} onChange={(installmentOverdue) => save({ reminders: { ...reminders, installmentOverdue } })} />
      {days("documentDays", "Missing IDs", "Before the upload deadline")}
    </SettingGroup>
  );
}

function Documents({ settings, reload }: SectionProps) {
  const save = useSaveSettings(settings.version);
  return (
    <SettingsPage>
      <SettingGroup title="ID photos" description="National IDs and passports are private. Only staff who may review IDs can open them.">
        <SettingRow label="Deleted" value={`${settings.retentionDays} days after the trip ends`}>
          <SettingForm<{ days: number | null }>
            initial={{ days: settings.retentionDays }}
            check={({ days }) => ({ days: days && days <= 365 ? undefined : "Enter 1 to 365 days" })}
            note={({ days }) => (days && days < settings.retentionDays ? "Photos of older trips are deleted sooner. This cannot be undone." : null)}
            onSave={({ days }) => save({ retentionDays: days! })}
            onReload={reload}
          >
            {({ draft, set, errors }) => <NumberInput label="Days after the trip ends" suffix="days" className="max-w-48" value={draft.days} onValueChange={(days) => set({ days })} error={errors.days} />}
          </SettingForm>
        </SettingRow>
      </SettingGroup>
    </SettingsPage>
  );
}
