# Spec — Abertura de CNPJ vendida pelo site

## Identificação
- Versão: 1.0 (19/12/2026), **aprovada pelo Paulo em 19/12/2026**. Workflow: `complex-development` v1.1 (pagamento, banco e webhook em produção).
- Branch: `feat/ajustes-contador`. Origem: tarefa 6 da planilha "Ajustes do contador – Exactra" e respostas do Paulo em 19/12/2026.
- Decisões já dadas pelo Paulo: o cliente paga os juros do parcelamento; a abertura é vendida pelo site com pagamento online; depois de pagar só a abertura, **só a equipe é avisada** (sem acesso à área do cliente); **o cliente escolhe** entre só a abertura ou a abertura com o plano; o pagamento é igual ao do plano (cartão em até 12x com juros, Pix ou boleto); o botão aparece no card de preço e no resultado do simulador para os perfis de abrir CNPJ.

> Atualização de 20/12/2026 (decisão 49, `docs/specs/preco-parcelado.md`): o plano passou a ter preço parcelado fixo. Com a abertura, o total é R$ 2.248,70 em 12x (cerca de 12x de R$ 187,39) ou R$ 2.099,90 à vista; a abertura sozinha segue R$ 209,90 em até 12x.

## Objetivo e limites
Vender a abertura de MEI ou de CNPJ técnico (R$ 209,90) no checkout que já existe, sozinha ou junto com o Plano Exactra (R$ 1.890,00 + R$ 209,90 = R$ 2.099,90).

Fora do escopo: acompanhar a abertura dentro da área do cliente; preço diferente entre MEI e técnico; taxas de órgãos públicos (continuam pagas por quem contrata, como diz o termo).

## Desenho
- **Pedido de abertura** (`OpeningOrder`, tabela nova): tipo (`MEI` | `TECNICO`), valor, situação (`PENDING_PAYMENT` → `PAID` | `CANCELED`), forma de pagamento, dados de quem comprou (nome, e-mail, telefone, CPF/CNPJ, consentimento, lead), o id da preferência e do pagamento do Mercado Pago e, quando vem com o plano, o contrato.
- **Só a abertura:** cria um pedido de abertura com uma preferência do Mercado Pago própria (`external_reference = opening:<id>`). **Não cria cliente nem contrato**, então não dá acesso à área do cliente nem entra nas regras de renovação e vencimento.
- **Abertura com o plano:** cria o contrato do plano como hoje, com `amountCents` = R$ 2.099,90, e um pedido de abertura ligado a ele. Um pagamento só, uma preferência só com dois itens. Quando o webhook ativa o contrato, o pedido vira `PAID` na mesma transação. A renovação continua cobrando só o plano.
- **Webhook:** o mesmo endpoint e a mesma idempotência (`WebhookEvent`). A referência `opening:` vai para a regra do pedido; qualquer outra continua indo para o contrato. Estorno ou chargeback de um pedido de abertura o marca como `CANCELED` e avisa a equipe. Valor diferente avisa a equipe, como já acontece com o contrato.
- **Aviso:** ao ser pago, o pedido manda um e-mail para a equipe (`ADMIN_NOTIFY_EMAIL`) com o tipo, a pessoa e o WhatsApp, e um e-mail para quem comprou: "recebemos o pagamento, vamos falar com você pelo WhatsApp".
- **Admin:** uma lista "Aberturas" com os pedidos (pagos primeiro, depois os pendentes), com tipo, pessoa, contato, valor, data e se veio com o plano.
- **Site:** o card de preço ganha uma linha "Vai abrir o CNPJ? Abertura de MEI ou CNPJ técnico por R$ 209,90" com um botão. O resultado do simulador, para os perfis `abrir-mei` e `abrir-tecnico`, mostra o mesmo convite. O checkout ganha a escolha "O que você quer contratar": só a abertura, ou a abertura com o plano (para quem chega pelo plano, o padrão continua sendo só o plano). A página de status mostra o pedido de abertura.
- **Pedidos abandonados:** o job diário cancela os pedidos pendentes há mais de 8 dias, a mesma regra dos contratos.
- **Termos:** "A abertura de empresa não faz parte do plano. Ela pode ser contratada à parte, por R$ 209,90; as taxas de órgãos públicos são pagas por quem contrata."

## Requisitos e aceitação
| Requisito | Critério verificável | Verificação |
|---|---|---|
| REQ-A01 Só a abertura | CA: `POST /checkout/sessions` com o produto abertura cria um pedido de R$ 209,90, sem `Customer` e sem `Contract`, e devolve a URL do Mercado Pago. | e2e |
| REQ-A02 Abertura com o plano | CA: o produto combinado cria um contrato de R$ 2.099,90 e um pedido ligado; a preferência tem dois itens que somam o total. | e2e, unitário do provider |
| REQ-A03 Pagamento confirma | CA: o webhook aprovado de `opening:<id>` marca o pedido como `PAID` uma vez só (uma entrega repetida não muda nada) e avisa a equipe e quem comprou; o do combinado ativa o contrato e marca o pedido. | e2e |
| REQ-A04 Sem acesso indevido | CA: quem comprou só a abertura não tem login nem contrato; os contadores do admin e as regras de acesso não mudam. | e2e |
| REQ-A05 Estorno e divergência | CA: estorno ou chargeback cancela o pedido e avisa; valor diferente avisa e não confirma. | e2e |
| REQ-A06 Abandono | CA: um pedido pendente há mais de 8 dias é cancelado pelo job. | unitário/e2e do job |
| REQ-A07 Telas | CA: card, simulador, checkout, status e lista "Aberturas" no admin, com textos em pt-BR. | lint, tsc, navegador |

## Riscos e rollback
- **Risco:** um erro no roteamento do webhook pode deixar de ativar contratos. **Mitigação:** a referência sem `opening:` segue o mesmo caminho de hoje, coberto pelos testes de ponta a ponta que já existem.
- **Risco:** a migration cria uma tabela nova e não altera dados existentes. **Rollback:** reverter o deploy; a tabela nova pode ficar sem uso.
- O checkout de produção continua atrás de `CHECKOUT_ENABLED`.

## Rastreabilidade
| Requisito | Código | Teste / evidência |
|---|---|---|
| REQ-A01 | `packages/shared` (`OPENING`, `checkoutTotalCents`, `createCheckoutSchema.product/opening`), `schema.prisma` (`OpeningOrder`), migration `20261219010000_opening_orders`, `checkout.controller.ts` (`createOpening`, `GET /openings/:id/status`) | `opening.e2e-spec.ts` ("sells the opening alone…"), `simulator.test.ts` |
| REQ-A02 | `checkout.controller.ts` (produto `plan_opening`), `payment-provider.ts` (`planItem`, `openingItem`), `mercado-pago.provider.ts` (itens) | `opening.e2e-spec.ts` ("…with the plan in one payment…") |
| REQ-A03 | `webhook.controller.ts` (`reviewOpening`), `contract-lifecycle.ts` (`applyOpeningEvent` e pedido ligado ao contrato), `notifications.ts` (`notifyOpeningPaid`), `packages/emails` (`renderOpeningNoticeEmail`, `renderOpeningPaidEmail`) | `opening.e2e-spec.ts` (entrega repetida, e-mails) |
| REQ-A04 | sem `Customer` nem `Contract` no pedido sozinho | `opening.e2e-spec.ts` (contagens, sem login) |
| REQ-A05 | `reviewOpening`, `sendPaymentAlert` (pedido) | `opening.e2e-spec.ts` (valor diferente, estorno de outro pagamento e do pagamento que pagou) |
| REQ-A06 | `expiry.job.ts` (`abandonedOpenings`) | `opening.e2e-spec.ts` ("…cancels the abandoned ones") |
| REQ-A07 | `CheckoutForm.tsx`, `PaymentStatus.tsx`, `PlanCard.tsx`, `ResultView.tsx`, `OpeningsTable.tsx`, `/admin/aberturas`, `config/checkout.ts`, `config/legal.ts` | lint, tsc, build, navegador (modo de teste) |

Também: desativar um cliente cancela o pedido pendente ligado ao contrato pendente; apagar um cliente apaga o pedido ligado (`customer-removal.ts`). O mesmo webhook continua ativando contratos (os 80 testes de ponta a ponta anteriores passaram junto com os 5 novos).

## Auditoria (19/12/2026)
Revisão independente por outro agente, somente leitura: **conforme com ressalvas**, nenhum achado crítico. O roteamento `opening:` não altera o caminho dos contratos; idempotência, conferência de valor/provedor/status e o papel admin estão corretos.

| Achado | Gravidade | Situação |
|---|---|---|
| 1. Pedido não pago guarda nome, CPF, e-mail e telefone sem prazo | Importante | Corrigido com o aval do Paulo: o job diário de retenção (`lead-retention.job.ts`) apaga pedidos cancelados sem pagamento 30 dias depois; os pagos ficam como registro da venda; a política de privacidade cita o prazo |
| 2. Faltavam testes do combinado (valor só do plano, entrega repetida, chargeback), chargeback da abertura sozinha, admin sem login, status do combinado | Importante | Corrigido: 3 testes novos em `opening.e2e-spec.ts` |
| 3. Dois pagamentos aprovados quase juntos: o segundo entrava sem aviso | Menor | Corrigido: alerta `PAYMENT_NOT_NEEDED` quando o pedido já foi pago por outro pagamento (`webhook.controller.ts`) |
| 4. A receita do admin soma a abertura no combinado | Menor | Mantido: a receita é o valor recebido; as contagens não mudam |
| 5. Status do combinado não mostrava a abertura | Menor | Corrigido: `opening` em `contractStatusResponseSchema` e no resumo da página |
| 6. Termos citam "o preço informado na contratação", não R$ 209,90 | Menor | Mantido de propósito: não precisa mudar o termo quando o preço mudar |
| 7. Alerta de estorno do combinado não cita a abertura | Menor | Mantido: a lista "Aberturas" mostra o pedido cancelado |
| 8. Estorno parcial só da abertura no combinado não cancela o pedido | Menor | Mantido: gera alerta de reembolso parcial e a equipe decide |
| 9. "Renovar" no `/app` pode retomar um checkout combinado pendente | Menor | Mantido: borda rara; o link continua sendo da compra que a pessoa fez |
| 10. Lista do admin limitada a 200 | Menor | Mantido por ora |
| Anexos da guia: checagem e vínculo não eram atômicos | Menor | Corrigido: o vínculo repete o filtro dentro da transação e confere a contagem |

Testes depois das correções: 89 de 89 de ponta a ponta na API, 29 unitários da API, 47 do shared; lint e tsc do site e da API.
