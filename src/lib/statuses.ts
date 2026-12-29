export type Tone = "success" | "warning" | "danger" | "neutral";

interface Status {
  label: string;
  tone: Tone;
  /** Nothing left to do. Dense tables show it as plain text, so chips point only at work. */
  settled?: boolean;
}

/** The one place that decides what a status is called and how it looks (DSH-41). */
export const statuses = {
  booking: {
    held: { label: "Held", tone: "warning" },
    pending_permission: { label: "Pending permission", tone: "warning" },
    confirmed: { label: "Confirmed", tone: "success", settled: true },
    cancelled: { label: "Cancelled", tone: "neutral" },
    expired: { label: "Expired", tone: "neutral" },
  },
  permission: {
    not_required: { label: "Not needed", tone: "neutral", settled: true },
    awaiting_booker: { label: "Not signed", tone: "warning" },
    awaiting_guardian: { label: "Waiting for guardian", tone: "warning" },
    signed: { label: "Signed", tone: "success", settled: true },
  },
  document: {
    not_required: { label: "Not needed", tone: "neutral", settled: true },
    missing: { label: "Missing", tone: "danger" },
    submitted: { label: "Waiting review", tone: "warning" },
    approved: { label: "Approved", tone: "success", settled: true },
    rejected: { label: "Rejected", tone: "danger" },
  },
  installment: {
    upcoming: { label: "Upcoming", tone: "neutral" },
    due: { label: "Due", tone: "warning" },
    overdue: { label: "Overdue", tone: "danger" },
    paid: { label: "Paid", tone: "success", settled: true },
  },
  receipt: {
    waiting: { label: "Waiting review", tone: "warning" },
    accepted: { label: "Accepted", tone: "success", settled: true },
    rejected: { label: "Rejected", tone: "danger" },
  },
  issue: {
    open: { label: "Payment issue", tone: "danger" },
    resolved: { label: "Resolved", tone: "neutral", settled: true },
  },
  cancellation: {
    requested: { label: "Waiting review", tone: "warning" },
    processing: { label: "Processing refund", tone: "warning" },
    refunded: { label: "Refunded", tone: "success" },
    closed: { label: "Cancelled, no refund", tone: "neutral" },
    failed: { label: "Refund failed", tone: "danger" },
    declined: { label: "Declined", tone: "neutral" },
  },
  request: {
    new: { label: "New", tone: "warning" },
    contacted: { label: "Contacted", tone: "neutral" },
    quoted: { label: "Quoted", tone: "neutral" },
    won: { label: "Won", tone: "success" },
    lost: { label: "Lost", tone: "neutral" },
  },
  trip: {
    draft: { label: "Draft", tone: "neutral" },
    published: { label: "Published", tone: "success" },
    archived: { label: "Archived", tone: "neutral" },
  },
  member: {
    active: { label: "Active", tone: "success", settled: true },
    invited: { label: "Invited", tone: "warning" },
    inactive: { label: "Not active", tone: "neutral" },
  },
  rule: {
    active: { label: "In use", tone: "success" },
    paused: { label: "Paused", tone: "neutral" },
  },
} as const satisfies Record<string, Record<string, Status>>;

export type StatusKind = keyof typeof statuses;
export type StatusOf<K extends StatusKind> = Extract<keyof (typeof statuses)[K], string>;

export function getStatus<K extends StatusKind>(kind: K, status: StatusOf<K>): Status {
  return (statuses[kind] as Record<string, Status>)[status];
}

/** "Pending permission" is not stored: it is a held booking whose slip is not signed (design 11.3). */
export function bookingStatus(
  status: Exclude<StatusOf<"booking">, "pending_permission">,
  permission: StatusOf<"permission">,
): StatusOf<"booking"> {
  const waiting = permission === "awaiting_booker" || permission === "awaiting_guardian";
  return status === "held" && waiting ? "pending_permission" : status;
}

export function paymentStatus(installments: { paid: number; total: number; overdue: boolean; dueToday?: boolean }): Status {
  const { paid, total, overdue, dueToday } = installments;
  if (overdue) return { label: "Overdue", tone: "danger" };
  if (paid === total) return { label: "Paid in full", tone: "neutral" };
  if (dueToday) return { label: "Due today", tone: "warning" };
  if (paid === 0) return { label: "Not paid", tone: "warning" };
  return { label: `${paid} of ${total} paid`, tone: "neutral" };
}
