import type { BillingPeriod, CheckoutProduct, OpeningKind, OpeningStatus, PaymentMethod, PaymentPlan } from "@exactra/shared";

/** Online checkout is on only when NEXT_PUBLIC_CHECKOUT_ENABLED=true (see .env.example). */
export const CHECKOUT_ENABLED = process.env.NEXT_PUBLIC_CHECKOUT_ENABLED === "true";

/** Every method pays the one-year contract upfront (docs/plano.md, decision 22). */
export const methodLabels: Record<PaymentMethod, { label: string }> = {
  CARD: { label: "Cartão de crédito" },
  PIX: { label: "Pix" },
  BOLETO: { label: "Boleto" },
  OTHER: { label: "Saldo ou outro meio" },
};

/** The only payment provider since 11/11/2026 (docs/specs/remover-stripe.md). */
export const MERCADO_PAGO = "Mercado Pago";

export const periodLabels: Record<BillingPeriod, string> = {
  MONTHLY: "Mensal",
  QUARTERLY: "3 meses",
  SEMIANNUAL: "6 meses",
  ANNUAL: "12 meses",
};

/** The two prices of the plan (docs/specs/preco-parcelado.md): fixed 12x on the card, or less upfront. */
export const paymentPlanCopy: Record<PaymentPlan, { label: (installment: string, upfront: string) => string; hint: (total: string) => string }> = {
  installments: {
    label: (installment) => `12x de ${installment} no cartão`,
    hint: (total) => `Total de ${total}, sem juros. Só cartão de crédito.`,
  },
  upfront: {
    label: (_installment, upfront) => `À vista: ${upfront}`,
    hint: () => "Pix, boleto ou cartão em 1x. Sai mais barato.",
  },
};

/** ?produto= in links (landing card, simulator) → checkout product. */
export const productParams: Record<string, CheckoutProduct> = { abertura: "opening", "abertura-plano": "plan_opening", plano: "plan" };

export const checkoutCopy = {
  title: "Contratar a Exactra",
  productTitle: "O que você quer contratar",
  products: {
    plan: { label: "Plano Exactra", hint: "Contabilidade completa por 12 meses" },
    plan_opening: { label: "Abertura + Plano Exactra", hint: "Abrimos o seu CNPJ e cuidamos da contabilidade por 12 meses" },
    opening: { label: "Só a abertura", hint: "Abrimos o seu CNPJ. O plano você contrata depois, se quiser" },
  } satisfies Record<CheckoutProduct, { label: string; hint: string }>,
  openingTitle: "Tipo de abertura",
  openingKinds: {
    MEI: { label: "MEI", hint: "Microempreendedor individual" },
    TECNICO: { label: "CNPJ técnico", hint: "Empresa para profissional de serviço técnico ou liberal" },
  } satisfies Record<OpeningKind, { label: string; hint: string }>,
  openingNote: "As taxas cobradas por órgãos públicos na abertura (Junta Comercial, prefeitura e outros) são pagas à parte.",
  openingOnlyNote: "Pagamento único. Você pode desistir em até 7 dias após a contratação, com reembolso integral.",
  oneOff: "pagamento único",
  /** Mercado Pago failure back_url: /checkout?cancelado=1 */
  canceled: {
    title: "Pagamento não concluído",
    text: "Você pode tentar de novo quando quiser.",
  },
  back: "Voltar para o site",
  planTitle: "Plano",
  perYear: "contrato anual",
  contract: "Contrato anual",
  methodTitle: "Forma de pagamento",
  mercadoPagoMethod: "O pagamento é feito no Mercado Pago.",
  openingMethod: "Cartão de crédito em até 12x, Pix ou boleto, no Mercado Pago.",
  customerTitle: "Seus dados",
  fields: {
    name: { label: "Nome completo", placeholder: "Seu nome" },
    email: { label: "E-mail", placeholder: "voce@email.com" },
    phone: { label: "WhatsApp", placeholder: "(00) 00000-0000" },
    document: { label: "CPF ou CNPJ", placeholder: "Somente números" },
  },
  consentStart: "Concordo com os",
  termsLink: { href: "/termos", label: "termos de uso" },
  consent: "e autorizo a Exactra a tratar meus dados para prestar o serviço, conforme a",
  consentLink: { href: "/privacidade", label: "política de privacidade" },
  summaryTitle: "Resumo",
  totalNow: "Total",
  inInstallments: (total: string) => `No cartão de crédito, sem juros. Total de ${total}.`,
  annualNote: "Contrato de 12 meses. Você pode desistir em até 7 dias após a contratação, com reembolso integral.",
  submit: "Ir para o pagamento",
  submitting: "Abrindo pagamento...",
  secureNote: "O pagamento é feito no ambiente seguro do Mercado Pago. Não guardamos dados de cartão.",
  placeholderNote: "Valores de exemplo, ainda em validação.", // PLACEHOLDER
  errors: {
    name: "Informe seu nome completo.",
    email: "Confira o e-mail.",
    phone: "Informe um WhatsApp com DDD.",
    document: "Informe um CPF ou CNPJ válido.",
    consent: "Precisamos do seu consentimento para continuar.",
    opening: "Escolha o tipo de abertura.",
    request: "Não foi possível abrir o pagamento agora. Tente de novo em instantes.",
  },
  disabled: {
    title: "Contratação online em breve",
    text: "Enquanto isso, fale com a gente pelo WhatsApp e contrate com o nosso time.",
    cta: "Contratar pelo WhatsApp",
    whatsappText: (plan: string) => `Olá! Quero contratar o ${plan}.`,
  },
};

/** Status page of an opening bought alone (/checkout/status?opening=&token=). */
export const openingStatusCopy: Record<OpeningStatus, { title: string; text: string }> = {
  PENDING_PAYMENT: {
    title: "Aguardando confirmação",
    text: "Assim que o Mercado Pago confirmar o pagamento, você recebe um e-mail e nosso time chama você no WhatsApp. No boleto, a confirmação leva de 1 a 3 dias úteis.",
  },
  PAID: {
    title: "Pagamento confirmado",
    text: "Recebemos o pagamento da abertura. Em até 1 dia útil, nosso time chama você no WhatsApp para pedir os documentos e começar.",
  },
  CANCELED: {
    title: "O pagamento não foi concluído",
    text: "Este pedido foi cancelado. Você pode tentar de novo ou falar com a gente pelo WhatsApp.",
  },
};

export const statusCopy = {
  loading: "Conferindo seu pagamento...",
  missing: {
    title: "Não encontramos essa contratação",
    text: "O link pode estar incompleto. Se você já pagou, fale com a gente pelo WhatsApp.",
  },
  active: {
    title: "Pagamento confirmado",
    text: "Boas-vindas à Exactra! Recebemos sua contratação e nosso time vai te chamar no WhatsApp para começar.", // PLACEHOLDER: no deadline until confirmed
  },
  pending: {
    MERCADO_PAGO: {
      title: "Aguardando confirmação",
      text: "Assim que o Mercado Pago confirmar o pagamento, sua contratação será ativada. Esta página atualiza sozinha por alguns minutos.",
    },
    BOLETO: {
      title: "Boleto gerado",
      text: "Assim que o banco confirmar o pagamento (1 a 3 dias úteis), sua contratação é ativada e você recebe um e-mail.",
    },
    PIX: {
      title: "Aguardando o Pix",
      text: "Assim que o Pix for confirmado, sua contratação é ativada. Esta página atualiza sozinha.",
    },
    CARD: {
      title: "Processando o pagamento",
      text: "Estamos aguardando a confirmação do cartão. Esta página atualiza sozinha.",
    },
    OTHER: {
      title: "Aguardando confirmação",
      text: "Esta página atualiza sozinha por alguns minutos.",
    },
  },
  failed: {
    title: "O pagamento não foi concluído",
    text: "Nenhum valor foi cobrado. Você pode tentar de novo ou falar com a gente pelo WhatsApp.",
    retry: "Tentar de novo",
  },
  summary: (plan: string, period: string, method: string) => `${plan}, ${period.toLowerCase()}, ${method.toLowerCase()}`,
  whatsapp: "Falar no WhatsApp",
  whatsappText: "Olá! Acabei de contratar a Exactra.",
  openingWhatsappText: "Olá! Paguei a abertura pelo site e quero começar.",
  home: "Voltar para o site",
};
