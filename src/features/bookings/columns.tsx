import { NameCell, type DataColumn } from "@/components/data-table";
import { StatusChip } from "@/components/status/StatusChip";
import { bookingStatus, paymentStatus } from "@/components/status/statuses";
import { Chip } from "@/components/ui";
import type { BookingRow, RoomPick } from "@/lib/api/schemas/booking";
import { formatShortDate } from "@/lib/dates";
import { formatEgp } from "@/lib/money";
import { formatPhone } from "@/lib/phone";
import { routes } from "@/lib/routes";

const NONE = <span className="text-muted">—</span>;

function Room({ room }: { room: RoomPick }) {
  if (room.state === "off") return NONE;
  if (room.state === "matched") return <>With {room.friend}</>;
  return <span className="text-muted">{room.state === "waiting" ? `Waiting for ${room.friend}` : "No pick yet"}</span>;
}

function Payment({ row }: { row: BookingRow }) {
  const { label, tone } = paymentStatus(row.installments);
  return <Chip tone={tone}>{label}</Chip>;
}

/** `saveFood` is left out for people who may only look. */
export const createBookingColumns = (saveFood?: (row: BookingRow, value: string) => Promise<unknown>): DataColumn<BookingRow>[] => [
  {
    id: "student",
    header: "Student",
    locked: true,
    sort: "name",
    size: 260,
    cell: (row) => <NameCell href={routes.booking(row.id)} title={row.travellerName} detail={row.grade ? `${row.grade} · booked by ${row.bookerName}` : `Booked by ${row.bookerName}`} />,
  },
  { id: "payment", header: "Payment", sort: "payment", size: 140, cell: (row) => <Payment row={row} /> },
  {
    id: "due",
    header: "Due",
    sort: "due",
    size: 100,
    cell: (row) => (row.nextDueDate ? <span className={row.installments.overdue ? "text-danger" : undefined}>{formatShortDate(row.nextDueDate)}</span> : NONE),
  },
  { id: "document", header: "ID", sort: "document", size: 150, cell: (row) => <StatusChip kind="document" status={row.document} quiet /> },
  { id: "permission", header: "Permission slip", size: 180, cell: (row) => <StatusChip kind="permission" status={row.permission} quiet /> },
  { id: "room", header: "Room", size: 180, cell: (row) => <Room room={row.room} /> },
  { id: "status", header: "Status", sort: "status", size: 170, hidden: true, cell: (row) => <StatusChip kind="booking" status={bookingStatus(row.status, row.permission)} quiet /> },
  { id: "code", header: "Booking code", size: 130, hidden: true, cell: (row) => row.code },
  { id: "trip", header: "Trip", size: 200, hidden: true, cell: (row) => row.tripName },
  { id: "outstanding", header: "Unpaid", sort: "outstanding", size: 130, align: "end", hidden: true, cell: (row) => formatEgp(row.outstanding) },
  { id: "booked", header: "Booked", sort: "created", size: 110, hidden: true, cell: (row) => formatShortDate(row.createdAt.slice(0, 10)) },
  { id: "phone", header: "Parent phone", size: 150, hidden: true, cell: (row) => formatPhone(row.bookerPhone) },
  { id: "bus", header: "Bus seat", size: 110, hidden: true, cell: (row) => row.busSeat ?? NONE },
  {
    id: "food",
    header: "Food needs",
    size: 200,
    hidden: true,
    cell: (row) => row.dietary ?? NONE,
    edit: saveFood ? { kind: "text", label: (row) => `food needs of ${row.travellerName}`, value: (row) => row.dietary ?? "", save: saveFood } : undefined,
  },
];
