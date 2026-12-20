import { z } from "zod";
import {
  BILLING_PERIODS,
  CHECKOUT_PAYMENT_METHODS,
  CHECKOUT_PRODUCTS,
  CONTRACT_STATUSES,
  OPENING_KINDS,
  OPENING_STATUSES,
  PAYMENT_METHODS,
  PAYMENT_PLANS,
  PAYMENT_PROVIDERS,
  PLAN_IDS,
  STORED_PLAN_IDS,
} from "./enums";
import { simulatorAnswersSchema, simulatorResultSchema } from "./simulator";
import { isValidTaxId } from "./tax-id";

export const utmSchema = z
  .object({
    source: z.string(),
    medium: z.string(),
    campaign: z.string(),
    term: z.string(),
    content: z.string(),
  })
  .partial();

/** POST /leads */
export const createLeadSchema = z.object({
  name: z.string().min(2).max(120),
  whatsapp: z.string().min(10).max(20),
  email: z.string().email().optional(),
  answers: simulatorAnswersSchema,
  result: simulatorResultSchema,
  utm: utmSchema.optional(),
  consent: z.literal(true),
});
export type CreateLeadInput = z.infer<typeof createLeadSchema>;

/** Response of POST /leads. The API recomputes `result` with the current rules. */
export const createLeadResponseSchema = z.object({ id: z.string(), result: simulatorResultSchema });
export type CreateLeadResponse = z.infer<typeof createLeadResponseSchema>;

/** POST /checkout/sessions */
export const createCheckoutSchema = z.object({
  /** "opening" sells only the company opening (no contract, no customer area); "plan_opening" sells both in one payment. */
  product: z.enum(CHECKOUT_PRODUCTS).default("plan"),
  /** Required when the product includes the opening. */
  opening: z.enum(OPENING_KINDS).optional(),
  /** 12 fixed card installments (default) or the lower upfront price. Ignored for the opening alone. */
  paymentPlan: z.enum(PAYMENT_PLANS).default("installments"),
  plan: z.enum(PLAN_IDS),
  period: z.enum(BILLING_PERIODS),
  method: z.enum(CHECKOUT_PAYMENT_METHODS),
  customer: z.object({
    name: z.string().min(2).max(120),
    email: z.string().email(),
    phone: z.string().min(10).max(20),
    document: z.string().min(11).max(18).refine(isValidTaxId), // CPF or CNPJ
  }),
  leadId: z.string().optional(),
  consent: z.literal(true),
}).refine((c) => c.product === "plan" || c.opening, { path: ["opening"], message: "Escolha o tipo de abertura" });
export type CreateCheckoutInput = z.input<typeof createCheckoutSchema>;
/** The body after validation (product defaulted), as the API reads it. */
export type CreateCheckoutData = z.infer<typeof createCheckoutSchema>;

export const checkoutResponseSchema = z.object({
  /** null when only the opening was bought. */
  contractId: z.string().nullable(),
  /** Set when the purchase includes the opening. */
  openingId: z.string().nullable().default(null),
  checkoutUrl: z.string().url(),
  statusToken: z.string(),
});
export type CheckoutResponse = z.infer<typeof checkoutResponseSchema>;

/** GET /contracts/:id/status?token=... */
export const contractStatusResponseSchema = z.object({
  contractId: z.string(),
  status: z.enum(CONTRACT_STATUSES),
  method: z.enum(PAYMENT_METHODS),
  provider: z.enum(PAYMENT_PROVIDERS).default("STRIPE"),
  plan: z.enum(STORED_PLAN_IDS),
  period: z.enum(BILLING_PERIODS),
  /** The company opening bought with the plan, if any. */
  opening: z.object({ kind: z.enum(OPENING_KINDS), status: z.enum(OPENING_STATUSES) }).nullable().default(null),
});
export type ContractStatusResponse = z.infer<typeof contractStatusResponseSchema>;

/** GET /openings/:id/status?token=... (only the opening was bought) */
export const openingStatusResponseSchema = z.object({
  openingId: z.string(),
  kind: z.enum(OPENING_KINDS),
  status: z.enum(OPENING_STATUSES),
  method: z.enum(PAYMENT_METHODS),
});
export type OpeningStatusResponse = z.infer<typeof openingStatusResponseSchema>;

/** Row of GET /admin/openings */
export const adminOpeningRowSchema = z.object({
  id: z.string(),
  kind: z.enum(OPENING_KINDS),
  status: z.enum(OPENING_STATUSES),
  method: z.enum(PAYMENT_METHODS),
  amountCents: z.number().int(),
  name: z.string(),
  email: z.string(),
  phone: z.string(),
  document: z.string(),
  /** Set when the opening was bought with the plan. */
  contractId: z.string().nullable(),
  paidAt: z.string().nullable(),
  createdAt: z.string(),
});
export type AdminOpeningRow = z.infer<typeof adminOpeningRowSchema>;
export const adminOpeningsSchema = z.array(adminOpeningRowSchema);

/** GET /admin/metrics */
export const adminMetricsSchema = z.object({
  activeCustomers: z.number().int(),
  newThisMonth: z.number().int(),
  contractedRevenueCents: z.number().int(),
  pendingPayment: z.number().int(),
  expiringIn30Days: z.number().int(),
  byPlan: z.record(z.string(), z.number().int()),
  byMethod: z.record(z.string(), z.number().int()),
});
export type AdminMetrics = z.infer<typeof adminMetricsSchema>;

/** Row of GET /admin/contracts */
export const adminContractRowSchema = z.object({
  id: z.string(),
  customerName: z.string(),
  email: z.string(),
  phone: z.string(),
  document: z.string(),
  plan: z.enum(STORED_PLAN_IDS),
  period: z.enum(BILLING_PERIODS),
  method: z.enum(PAYMENT_METHODS),
  status: z.enum(CONTRACT_STATUSES),
  startsAt: z.string().nullable(),
  endsAt: z.string().nullable(),
});
export type AdminContractRow = z.infer<typeof adminContractRowSchema>;
