# Spec — Preço parcelado fixo (12x de R$ 169,90)

## Identificação
- Versão: 1.0 (20/12/2026). Decisão do Paulo em 20/12/2026: "preço parcelado fixo em 12x de R$ 169,90". Workflow: `complex-development` v1.1 (preço e checkout). Decisão 49 do `docs/plano.md`.
- Branch: `feat/ajustes-contador` (PR #89).

## Objetivo
O mercado anuncia o valor mensal. O site passa a mostrar em destaque **12x de R$ 169,90 no cartão** e, menor, **ou R$ 1.890 à vista**. O cliente paga exatamente o que o site mostra.

## Desenho
- Dois preços do plano no `packages/shared` (`PLANS.exactra`): à vista R$ 1.890,00 (`annualPriceCents`) e parcelado 12 × R$ 169,90 = R$ 2.038,80 (`installments`).
- O checkout e a renovação pedem a forma: **12x no cartão** (padrão) ou **à vista** (Pix, boleto ou cartão em 1x). O contrato guarda o total da forma escolhida em `amountCents`; o webhook continua conferindo esse valor.
- Preferência do Mercado Pago:
  - 12x: R$ 2.038,80, até 12 parcelas com 12 sugeridas, só cartão de crédito (sem boleto, Pix, débito e lotérica).
  - À vista: R$ 1.890,00, 1 parcela, todos os meios.
  - Abertura sozinha: R$ 209,90, até 12 parcelas, todos os meios.
- Abertura com o plano: o preço da abertura (R$ 209,90) soma no total da forma escolhida (12x: R$ 2.248,70, cerca de 12x de R$ 187,39; à vista: R$ 2.099,90).
- **Requisito externo (Exactra):** na conta do Mercado Pago, ativar "parcelamento sem acréscimo" até 12x (a Exactra paga a taxa). Sem isso o Mercado Pago soma juros sobre os R$ 2.038,80 e o cliente paga mais que R$ 169,90. A configuração vale para toda a conta: a abertura sozinha em até 12x também sai sem juros para o cliente. Conferir antes de ligar `CHECKOUT_ENABLED`.
- Quem estiver na preferência de 12x ainda pode escolher menos parcelas no Mercado Pago, pagando os mesmos R$ 2.038,80; o site avisa que à vista o preço é menor.

## Requisitos e aceitação
| Requisito | Critério verificável | Verificação |
|---|---|---|
| REQ-P01 Preços | `planPriceCents('exactra','installments') = 203880`, `'upfront' = 189000`, `installmentCents = 16990`; com abertura, soma R$ 209,90. | `simulator.test.ts` |
| REQ-P02 Checkout | `paymentPlan` no `createCheckoutSchema` (padrão `installments`); contrato com o total da forma; preferência com as parcelas e os meios acima. | e2e (`checkout`, `mercado-pago`, `opening`) |
| REQ-P03 Renovação | `paymentPlan` no `renewInputSchema`, mesmo preço e mesma preferência. | e2e (`portal`) |
| REQ-P04 Telas | Card de preço, checkout, simulador e renovação mostram 12x de R$ 169,90 em destaque e R$ 1.890 à vista menor; termos e FAQ falam das duas formas. | lint, tsc, navegador |

## Riscos e rollback
- Risco principal: a conta do Mercado Pago sem parcelamento sem acréscimo (ver requisito externo). Mitigação: item no passo a passo de lançamento e checkout de produção desligado até conferir.
- Rollback: reverter o PR; não há migration.
