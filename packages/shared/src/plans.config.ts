import { BillingPeriod, CheckoutProduct, OpeningKind, PaymentMethod, PERIOD_MONTHS, PlanId, StoredPlanId } from "./enums";

/**
 * Prices are in BRL cents. Annual price set by the accountant on 14/12/2026
 * (docs/specs/ajustes-contador.md, decision 47).
 */
export const PRICES_ARE_PLACEHOLDER = false;

export interface PlanConfig {
  id: PlanId;
  name: string;
  tagline: string;
  /** Price of the one-year contract. */
  annualPriceCents: number;
  /** Card installments allowed for the annual price. */
  maxInstallments: number;
  features: string[];
}

/** A single plan on sale (docs/plano.md, decision 20), sold as a one-year contract (decision 22). */
export const PLANS: Record<PlanId, PlanConfig> = {
  exactra: {
    id: "exactra",
    name: "Plano Exactra",
    tagline: "Para prestadores de serviço, profissionais liberais e pequenos negócios",
    annualPriceCents: 189000, // R$ 1.890,00 upfront; card installments carry the interest
    maxInstallments: 12,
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

/** Total charged now, in cents: the annual price, whatever the payment method. */
export function totalPriceCents(plan: PlanId): number {
  return PLANS[plan].annualPriceCents;
}

/** Annual price split into equal parts, without interest. The buyer pays interest (decision 38): never advertise it as the installment. */
export function installmentCents(plan: PlanId): number {
  return Math.round(PLANS[plan].annualPriceCents / PLANS[plan].maxInstallments);
}

/** Annual price spread per month, used to show how much is left each month. */
export function monthlyEquivalentCents(plan: PlanId): number {
  return Math.round(PLANS[plan].annualPriceCents / PERIOD_MONTHS[CONTRACT_PERIOD]);
}

/**
 * Company opening sold apart from the plan (docs/specs/abertura-online.md), same price for MEI and technical CNPJ.
 * Public fees (Junta Comercial, prefeitura) are paid by the customer and are not included.
 */
export const OPENING = {
  priceCents: 20990,
  maxInstallments: 12,
  names: { MEI: "Abertura de MEI", TECNICO: "Abertura de CNPJ técnico" } satisfies Record<OpeningKind, string>,
} as const;

/** Total charged now for a checkout product. */
export function checkoutTotalCents(product: CheckoutProduct, plan: PlanId): number {
  if (product === "opening") return OPENING.priceCents;
  return totalPriceCents(plan) + (product === "plan_opening" ? OPENING.priceCents : 0);
}
