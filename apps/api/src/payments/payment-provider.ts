import { OPENING, PERIOD_MONTHS, PLANS, type BillingPeriod, type OpeningKind, type PaymentMethod, type PaymentProviderId, type PlanId } from '@exactra/shared';

export type CheckoutItem = { id: string; title: string; amountCents: number };

export interface CheckoutRequest {
  /** Contract id, or `opening:<id>` for an opening bought alone (see openingRef). */
  reference: string;
  /** What the buyer sees; the amounts add up to the total charged. */
  items: CheckoutItem[];
  /** Card installments offered (1 = upfront). */
  installments: number;
  /** Only credit card: the fixed 12x price (docs/specs/preco-parcelado.md). */
  cardOnly?: boolean;
  customer: { name: string; email: string };
  successUrl: string;
  cancelUrl: string;
}

const OPENING_PREFIX = 'opening:';
/** Payment reference of an opening bought alone; any other reference is a contract id. */
export const openingRef = (openingId: string) => `${OPENING_PREFIX}${openingId}`;
export const parseOpeningRef = (reference: string): string | null => (reference.startsWith(OPENING_PREFIX) ? reference.slice(OPENING_PREFIX.length) : null);

export const planItem = (plan: PlanId, period: BillingPeriod, amountCents: number): CheckoutItem => ({
  id: plan,
  title: `${PLANS[plan].name} (${PERIOD_MONTHS[period]} meses)`,
  amountCents,
});
export const openingItem = (kind: OpeningKind): CheckoutItem => ({ id: `opening-${kind.toLowerCase()}`, title: OPENING.names[kind], amountCents: OPENING.priceCents });

/** Provider-agnostic payment events that drive the contract lifecycle. */
export type PaymentEvent =
  /** One-year contract (or an opening, see parseOpeningRef) paid by card, Pix or boleto, immediately or after async confirmation. */
  | { type: 'prepaid.paid'; contractId: string; provider: PaymentProviderId; mercadoPagoPaymentId: string; method?: PaymentMethod; amountCents: number }
  /** Full refund or chargeback of a Mercado Pago payment: cancels the contract that payment activated. */
  | { type: 'payment.reversed'; contractId: string; mercadoPagoPaymentId: string; reason: 'REFUND' | 'CHARGEBACK' }
  /** Needs a person, the contract does not change. */
  | { type: 'payment.attention'; contractId: string; mercadoPagoPaymentId: string; reason: 'PARTIAL_REFUND' | 'DISPUTE' | 'CHARGEBACK_REVERSED' };

export interface VerifiedWebhook {
  id: string;
  type: string;
  payload: object;
  /** null when the event does not affect contracts. */
  event: PaymentEvent | null;
}

/** Every new contract is a one-off prepaid payment for one year (card, Pix or boleto). */
export abstract class PaymentProvider {
  /** False when no API key is configured. */
  abstract readonly configured: boolean;
  /** True with live (real money) keys. */
  abstract readonly liveMode: boolean;
  abstract createCheckout(req: CheckoutRequest): Promise<{ sessionId: string; url: string }>;
  /** Verifies the signature (throws if invalid) and normalizes the event. */
  abstract verifyWebhook(rawBody: Buffer, signature: string, requestId?: string, dataId?: string): VerifiedWebhook | Promise<VerifiedWebhook>;
}
