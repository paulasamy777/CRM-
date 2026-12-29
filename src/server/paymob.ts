import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { ApiError } from "@/lib/api/errors";
import { serverEnv } from "./env";

/**
 * Paymob Egypt: the Intention API, the hosted checkout, refunds, and the signature of the callback.
 * https://developers.paymob.com/paymob-docs. TripIt never registers a callback of its own (PAY-10).
 */
const HOST = "https://accept.paymob.com";

/** Stands in for Paymob until the owner gives the keys. It never runs next to real keys. */
export function isTestMode(): boolean {
  const { PAYMOB_SECRET_KEY, PAYMOB_TEST } = serverEnv();
  return !PAYMOB_SECRET_KEY && (PAYMOB_TEST === "true" || process.env.NODE_ENV !== "production");
}

const notReady = () => new ApiError(503, "paymob_not_configured", "Card payments are not set up yet. Please contact TripIt.");

/** Refuses before anything is saved when there is nobody to send the money through. */
export function assertPaymob(): void {
  const { PAYMOB_SECRET_KEY, PAYMOB_PUBLIC_KEY, PAYMOB_HMAC_SECRET, PAYMOB_INTEGRATION_IDS } = serverEnv();
  if (!isTestMode() && !(PAYMOB_SECRET_KEY && PAYMOB_PUBLIC_KEY && PAYMOB_HMAC_SECRET && PAYMOB_INTEGRATION_IDS)) throw notReady();
}

async function call(path: string, body: unknown): Promise<{ ok: boolean; status: number; body: Record<string, unknown> }> {
  const response = await fetch(`${HOST}${path}`, {
    method: "POST",
    headers: { Authorization: `Token ${serverEnv().PAYMOB_SECRET_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(20_000),
  });
  return { ok: response.ok, status: response.status, body: (await response.json().catch(() => ({}))) as Record<string, unknown> };
}

interface Checkout {
  chargeId: string;
  reference: string;
  amount: number;
  tripName: string;
  payer: { firstName: string; lastName: string; email: string; phone: string };
}

/** Where the family pays. The amount includes the card fee, and this page is the only place that shows it (PAY-01). */
export async function openCheckout({ chargeId, reference, amount, tripName, payer }: Checkout): Promise<string> {
  assertPaymob();
  const { APP_ORIGIN, PAYMOB_INTEGRATION_IDS, PAYMOB_PUBLIC_KEY } = serverEnv();
  if (isTestMode()) return new URL(`/api/paymob/test/${chargeId}`, APP_ORIGIN).href;
  const { ok, status, body } = await call("/v1/intention/", {
    amount,
    currency: "EGP",
    payment_methods: PAYMOB_INTEGRATION_IDS!.split(",").map(Number),
    items: [{ name: tripName.slice(0, 50), amount, quantity: 1 }],
    billing_data: { first_name: payer.firstName, last_name: payer.lastName, email: payer.email, phone_number: payer.phone },
    special_reference: reference,
  }).catch(() => ({ ok: false, status: 0, body: {} as Record<string, unknown> }));
  if (!ok || typeof body.client_secret !== "string") {
    // eslint-disable-next-line no-console
    console.error(`Paymob answered ${status} for ${reference}`);
    throw new ApiError(502, "paymob_failed", "We could not open the payment page. Nothing was charged. Please try again.");
  }
  return `${HOST}/unifiedcheckout/?${new URLSearchParams({ publicKey: PAYMOB_PUBLIC_KEY!, clientSecret: body.client_secret })}`;
}

/** Gives part of a transaction back. An answer that never came is not a "no", so it throws. */
export async function refundTransaction(transactionId: string, amount: number): Promise<{ done: boolean }> {
  if (isTestMode()) return { done: true };
  const { ok, body } = await call("/api/acceptance/void_refund/refund", { transaction_id: transactionId, amount_cents: amount });
  return { done: ok && body.success === true };
}

/** The parts of a transaction that Paymob signs, in this order. */
const SIGNED = ["amount_cents", "created_at", "currency", "error_occured", "has_parent_transaction", "id", "integration_id", "is_3d_secure", "is_auth", "is_capture", "is_refunded", "is_standalone_payment", "is_voided", "order.id", "owner", "pending", "source_data.pan", "source_data.sub_type", "source_data.type", "success"];

const read = (value: unknown, path: string) => path.split(".").reduce<unknown>((part, key) => (part as Record<string, unknown> | null)?.[key], value);
const secret = () => serverEnv().PAYMOB_HMAC_SECRET ?? (isTestMode() ? "only-for-the-test-checkout" : null);

export function signTransaction(transaction: unknown): string {
  const key = secret();
  if (!key) throw notReady();
  return createHmac("sha512", key).update(SIGNED.map((path) => String(read(transaction, path) ?? "")).join("")).digest("hex");
}

export function isSigned(transaction: unknown, given: string): boolean {
  const [a, b] = [Buffer.from(signTransaction(transaction)), Buffer.from(given.toLowerCase())];
  return a.length === b.length && timingSafeEqual(a, b);
}
