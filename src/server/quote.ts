import type { Discount } from "@/lib/api/schemas/trip";
import type { Piastres } from "@/lib/money";
import type { LoadedBooking } from "./bookings";

const off = (discount: Discount | null, price: Piastres): Piastres => (discount ? Math.min(price, discount.kind === "fixed" ? discount.value : Math.round((price * discount.value) / 100)) : 0);

/**
 * The discounts of one traveller, off the trip price (DSH-86). A sibling is anyone after the first traveller
 * of the family on this trip. When the two discounts do not go together, the family gets the better one.
 */
export function discountFor(price: Piastres, { payInFull, sibling, stacks }: { payInFull: Discount | null; sibling: Discount | null; stacks: boolean }): Piastres {
  const [full, brother] = [off(payInFull, price), off(sibling, price)];
  return stacks ? Math.min(price, full + brother) : Math.max(full, brother);
}

/** Takes a discount off the last payments first, so what is due now stays as it was. */
export function takeOff<T extends { amount: Piastres }>(rows: readonly T[], discount: Piastres): T[] {
  let rest = discount;
  return rows
    .toReversed()
    .map((row) => {
      const part = Math.min(rest, row.amount);
      rest -= part;
      return { ...row, amount: row.amount - part };
    })
    .toReversed();
}

export interface QuoteLine {
  bookingId: string;
  installmentId: string;
  /** Face amount, after the discount. */
  amount: Piastres;
  lateFee: Piastres;
}

/** What a family pays now: the next installment, or everything that is left (PAY-03). */
export function quote(booking: LoadedBooking, settle: "next" | "balance"): { lines: QuoteLine[]; discount: Piastres; total: Piastres } {
  const unpaid = booking.installments.filter((item) => !item.paidAt);
  const items = settle === "next" ? unpaid.slice(0, 1) : unpaid;
  // Paying the last installment is not paying early, so it gets nothing off.
  const discount = settle === "balance" && items.length > 1 ? off(booking.row.payoffDiscount, items.reduce((sum, item) => sum + item.amount, 0)) : 0;
  const lines = takeOff(items, discount).map((item) => ({ bookingId: booking.row.id, installmentId: item.id, amount: item.amount, lateFee: item.lateFee }));
  return { lines, discount, total: lines.reduce((sum, line) => sum + line.amount + line.lateFee, 0) };
}
