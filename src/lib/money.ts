/** Integer amount in piastres. EGP 1 is 100 piastres. Never a float (PAY-02). */
export type Piastres = number;

const whole = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });
const fraction = new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** 1450000 → "14,500". Decimals only when there are piastres. */
export function formatAmount(amount: Piastres): string {
  if (!Number.isInteger(amount)) throw new Error(`Expected integer piastres, got ${amount}`);
  return (amount % 100 === 0 ? whole : fraction).format(amount / 100);
}

/** 1450000 → "EGP 14,500". */
export function formatEgp(amount: Piastres): string {
  return `${amount < 0 ? "-" : ""}EGP ${formatAmount(Math.abs(amount))}`;
}

/**
 * What a person typed, in pounds, to piastres: "14,500.5" → 1450050.
 * It works on the digits, not on a float, so no amount is ever rounded.
 * Returns null when the text is not an amount with at most two decimals.
 */
export function parseEgp(text: string): Piastres | null {
  const match = /^(\d{1,9})(?:\.(\d{0,2}))?$/.exec(text.replace(/[,\s]/g, ""));
  if (!match) return null;
  return Number(match[1]) * 100 + Number((match[2] ?? "").padEnd(2, "0"));
}
