import { BillingPeriod, CheckoutProduct, OpeningKind, PaymentMethod, PaymentPlan, PlanId, StoredPlanId } from "./enums";

/**
 * Prices are in BRL cents. Annual price set by the accountant on 14/12/2026
 * (docs/specs/ajustes-contador.md, decision 47).
 */
export const PRICES_ARE_PLACEHOLDER = false;

export interface PlanConfig {
  id: PlanId;
  name: string;
  tagline: string;
  /** Upfront price of the one-year contract (Pix, boleto or card in one payment). */
  annualPriceCents: number;
  /** Fixed card installments, advertised as the monthly price (docs/specs/preco-parcelado.md). */
  installments: { count: number; amountCents: number };
  features: string[];
}

/** A single plan on sale (docs/plano.md, decision 20), sold as a one-year contract (decision 22). */
export const PLANS: Record<PlanId, PlanConfig> = {
  exactra: {
    id: "exactra",
    name: "Plano Exactra",
    tagline: "Para prestadores de serviço, profissionais liberais e pequenos negócios",
    annualPriceCents: 189000, // R$ 1.890,00 upfront
    installments: { count: 12, amountCents: 16990 }, // 12x R$ 169,90 = R$ 2.038,80, no extra interest for the buyer
    features: [
      "Contabilidade completa",
      "Impostos calculados e guias prontas",
      "Guias centralizadas, enviadas por e-mail",
      "Declarações obrigatórias",
      "Balanço e relatórios do ano",
      "Lembretes de vencimento",
      "Troca de contador sem custo",
      "Declaração do Imposto de Renda (pessoa física)",
      "Plataforma online",
      "Atendimento por WhatsApp, e-mail, telefone e vídeo",
    ],
  },
};

/** The plan sold today. */
export const CURRENT_PLAN = PLANS.exactra;

/** Names of the plans sold before decision 20, for contracts and leads already stored. */
const LEGACY_PLAN_NAMES: Record<Exclude<StoredPlanId, PlanId>, string> = {
  essencial: "Essencial (antigo)",
  profissional: "Profissional (antigo)",
  empresarial: "Empresarial (antigo)",
};

/** Display name and tagline of any stored plan id, current or legacy. */
export function planInfo(id: StoredPlanId): { name: string; tagline: string } {
  if (id in PLANS) return PLANS[id as PlanId];
  return { name: LEGACY_PLAN_NAMES[id as Exclude<StoredPlanId, PlanId>], tagline: "" };
}

/**
 * Every new contract lasts one year and is paid upfront: card (one charge or
 * installments), Pix or boleto. Shorter periods only exist on stored contracts.
 */
export const CONTRACT_PERIOD: BillingPeriod = "ANNUAL";

export function allowedPeriods(_method: PaymentMethod): BillingPeriod[] {
  return [CONTRACT_PERIOD];
}

/** Upfront price of the one-year contract, in cents. */
export function totalPriceCents(plan: PlanId): number {
  return PLANS[plan].annualPriceCents;
}

/** Price of the one-year contract for the chosen payment plan (decision 49). */
export function planPriceCents(plan: PlanId, paymentPlan: PaymentPlan): number {
  const p = PLANS[plan];
  return paymentPlan === "upfront" ? p.annualPriceCents : p.installments.count * p.installments.amountCents;
}

/** The fixed card installment, the price the site advertises per month (R$ 169,90). */
export function installmentCents(plan: PlanId): number {
  return PLANS[plan].installments.amountCents;
}

/** What the plan costs per month for the customer: the card installment. */
export function monthlyEquivalentCents(plan: PlanId): number {
  return installmentCents(plan);
}

/**
 * Company opening sold apart from the plan (docs/specs/abertura-online.md), same price for MEI and technical CNPJ.
 * Public fees (Junta Comercial, prefeitura) are paid by the customer and are not included.
 */
export const OPENING = {
  priceCents: 20990,
  names: { MEI: "Abertura de MEI", TECNICO: "Abertura de CNPJ técnico" } satisfies Record<OpeningKind, string>,
} as const;

/** Total charged now for a checkout product and payment plan. The opening costs the same either way. */
export function checkoutTotalCents(product: CheckoutProduct, plan: PlanId, paymentPlan: PaymentPlan = "installments"): number {
  if (product === "opening") return OPENING.priceCents;
  return planPriceCents(plan, paymentPlan) + (product === "plan_opening" ? OPENING.priceCents : 0);
}

/** Card installments offered at Mercado Pago for a purchase: 1 when paid upfront. */
export function checkoutInstallments(product: CheckoutProduct, paymentPlan: PaymentPlan): number {
  return product !== "opening" && paymentPlan === "upfront" ? 1 : PLANS.exactra.installments.count;
}
