"use client";

import { Plus, Search, X } from "lucide-react";
import { useState, type ReactNode } from "react";
import {
  Button,
  Card,
  CardHeader,
  Checkbox,
  ConfirmDialog,
  DateInput,
  DateTimeInput,
  Dialog,
  IconButton,
  Input,
  Menu,
  MenuItem,
  MenuSeparator,
  MoneyInput,
  PercentInput,
  Popover,
  RadioCards,
  Segmented,
  Select,
  Sheet,
  Switch,
  TabLinks,
  Textarea,
  toast,
  Tooltip,
} from "@/components/ui";
import { EmptyState, ErrorState, NoAccess, SkeletonRows } from "@/components/feedback";
import { StatusChip } from "@/components/status/StatusChip";
import { statuses, type StatusKind, type StatusOf } from "@/components/status/statuses";

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Card>
      <CardHeader title={title} />
      <div className="flex flex-col gap-4 p-4 sm:p-5">{children}</div>
    </Card>
  );
}

export function Gallery() {
  const [checked, setChecked] = useState(true);
  const [price, setPrice] = useState<number | null>(1_450_000);
  const [percent, setPercent] = useState<number | null>(50);
  const [date, setDate] = useState<string | null>("2027-03-12");
  const [closes, setCloses] = useState<string | null>("2027-02-20T23:59:00+02:00");
  const [on, setOn] = useState(true);
  const [who, setWho] = useState<"mine" | "everyone">("mine");
  const [panel, setPanel] = useState<"dialog" | "confirm" | "sheet" | null>(null);
  const close = () => setPanel(null);
  const [plan, setPlan] = useState<"full" | "deposit">("deposit");

  return (
    <div className="flex flex-col gap-6">
      <h1>Components</h1>

      <Section title="Buttons">
        <div className="flex flex-wrap gap-2">
          <Button variant="primary">Reply</Button>
          <Button variant="strong">Save</Button>
          <Button icon={<Plus />}>New trip</Button>
          <Button variant="ghost">Cancel</Button>
          <Button variant="danger">Reject</Button>
          <Button variant="strong" loading>
            Saving
          </Button>
          <Button disabled>Not available</Button>
          <IconButton label="Close">
            <X />
          </IconButton>
        </div>
      </Section>

      <Section title="Fields">
        <div className="grid gap-4 sm:grid-cols-2">
          <Input label="Trip name" placeholder="Fayoum Desert Escape" />
          <Input label="Search" hideLabel type="search" placeholder="Search students or parents" prefix={<Search />} />
          <MoneyInput label="Price per student" value={price} onValueChange={setPrice} hint="Face price, before any discount" />
          <PercentInput label="Refund" value={percent} onValueChange={setPercent} />
          <DateInput label="Departure" value={date} onValueChange={setDate} />
          <DateTimeInput label="Booking closes" value={closes} onValueChange={setCloses} />
          <Input label="Coordinator email" defaultValue="mona@" error="Enter a full email address" />
          <Select
            label="Destination"
            placeholder="Choose one"
            options={[
              { value: "fayoum", label: "Fayoum" },
              { value: "sokhna", label: "Ain Sokhna" },
            ]}
          />
          <Input label="Booking code" defaultValue="TP-10452" disabled />
          <Textarea label="Note" className="sm:col-span-2" rows={3} />
        </div>
      </Section>

      <Section title="Choices">
        <Checkbox checked={checked} onCheckedChange={setChecked} label="Both sides are readable" description="Every letter can be read" />
        <Checkbox checked="indeterminate" onCheckedChange={() => undefined} label="Some rows selected" />
        <div className="flex items-center gap-3">
          <Switch checked={on} onCheckedChange={setOn} label="Ask for an ID" />
          <Switch checked={false} pending onCheckedChange={() => undefined} label="Saving example" />
        </div>
        <RadioCards
          label="Payment plan"
          value={plan}
          onValueChange={setPlan}
          columns={2}
          options={[
            { value: "full", label: "Pay in full", description: "One payment now" },
            { value: "deposit", label: "Deposit and installments", description: "3 payments" },
          ]}
        />
      </Section>

      <Section title="Panels and messages">
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => setPanel("dialog")}>Dialog</Button>
          <Button onClick={() => setPanel("confirm")}>Confirm</Button>
          <Button onClick={() => setPanel("sheet")}>Sheet</Button>
          <Popover label="Example" trigger={<Button>Popover</Button>}>
            Filters go here.
          </Popover>
          <Menu trigger={<Button>Menu</Button>}>
            <MenuItem>Open booking</MenuItem>
            <MenuItem disabled>Not available</MenuItem>
            <MenuSeparator />
            <MenuItem danger>Cancel booking</MenuItem>
          </Menu>
          <Tooltip content="Extra help">
            <Button>Tooltip</Button>
          </Tooltip>
          <Button onClick={() => toast.success("Reminder sent to 4 families")}>Success message</Button>
          <Button onClick={() => toast.error("The reminder was not sent. Try again.")}>Error message</Button>
        </div>
        <Dialog
          open={panel === "dialog"}
          onOpenChange={close}
          title="Record payment"
          description="Farida Ali, TP-10452"
          footer={
            <>
              <Button onClick={close}>Cancel</Button>
              <Button variant="strong" onClick={close}>
                Record EGP 4,750
              </Button>
            </>
          }
        >
          <Input label="Amount" prefix="EGP" defaultValue="4,750" />
        </Dialog>
        <ConfirmDialog
          open={panel === "confirm"}
          onOpenChange={close}
          title="Refund this booking?"
          description="The money goes back to the card used to pay."
          confirmLabel="Refund EGP 7,250"
          danger
          onConfirm={close}
        />
        <Sheet open={panel === "sheet"} onOpenChange={close} title="Filters">
          Filters go here.
        </Sheet>
      </Section>

      <Section title="Statuses">
        {(Object.keys(statuses) as StatusKind[]).map((kind) => (
          <div key={kind} className="flex flex-wrap gap-2">
            {(Object.keys(statuses[kind]) as StatusOf<typeof kind>[]).map((status) => (
              <StatusChip key={status} kind={kind} status={status} />
            ))}
          </div>
        ))}
      </Section>

      <Section title="Page states">
        <SkeletonRows rows={2} />
        <EmptyState title="No bookings yet" description="They appear here as soon as a family books." />
        <ErrorState error={null} what="the bookings" onRetry={() => undefined} />
        <NoAccess />
      </Section>

      <Section title="Tabs">
        <Segmented
          label="Whose tasks"
          value={who}
          onValueChange={setWho}
          options={[
            { value: "mine", label: "Mine" },
            { value: "everyone", label: "Everyone" },
          ]}
          className="self-start"
        />
        <TabLinks
          label="Booking views"
          active="overdue"
          tabs={[
            { key: "all", label: "All", count: 64, href: "/dev/ui" },
            { key: "overdue", label: "Payment overdue", count: 4, href: "/dev/ui?view=overdue" },
            { key: "id", label: "ID missing", count: 6, href: "/dev/ui?view=id" },
          ]}
        />
      </Section>
    </div>
  );
}
