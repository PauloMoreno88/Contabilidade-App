# Spec — Ajustes do contador (10/12/2026)

## Identificação
- Versão: 1.2 (19/12/2026; 1.1 com as respostas da planilha, 1.2 com os anexos da guia). Workflow: `standard-development` v1.1 (vários arquivos e o contrato `packages/shared`).
- Branch: `feat/ajustes-contador`, saindo de `feat/app-v2`. Decisão 47 do `docs/plano.md`.
- Origem: prints anotados pelo contador em 10/12/2026. Controle das tarefas na planilha "Ajustes do contador – Exactra" (artefato).

## Objetivo e limites
Aplicar os apontamentos que não dependem de resposta: simulador, landing, login e formulário da empresa.

Na 1.1 entram, com as respostas da planilha: preço à vista (parte da tarefa 6), termos com Filipe Amorim (8) e as demais referências a funcionários e folha (11).

Na 1.2 entram os anexos da tela "Publicar guia" (12). Os juros do parcelamento ficam com o cliente (decisão 38), e a venda da abertura pelo site tem spec própria (`docs/specs/abertura-online.md`).

Fora do escopo: aba "Solicitações de documentos" (10), deixada em aberto pela Exactra em 19/12/2026.

## Requisitos e aceitação
| Requisito | Comportamento | Critério verificável | Verificação |
|---|---|---|---|
| REQ-001 | Perfis do simulador | CA-001: o passo 1 mostra Prestador de serviços, Profissional liberal, Abrir CNPJ MEI e Abrir CNPJ técnico; não mostra Comércio, Empresa com equipe nem Vou abrir meu CNPJ. | navegador (build local) |
| REQ-002 | Sem passo de funcionários | CA-002: o simulador tem 4 passos ("Passo 1 de 4"); `employees` é opcional no schema. | teste do shared, navegador |
| REQ-003 | Sem Lucro Presumido | CA-003: "Hoje você trabalha como?" não mostra Lucro Presumido. | navegador |
| REQ-004 | Leads antigos continuam válidos | CA-004: o schema aceita os valores antigos (`comercio`, `empresa`, `primeiro-cnpj`, `employees`, `presumido`) gravados em leads. | teste do shared |
| REQ-005 | Sobre nós | CA-005: sem o número "10+ anos de experiência". | navegador |
| REQ-006 | Serviços | CA-006: o serviço "Folha e pró-labore" vira "Pró-labore", sem admissões e salários (também no rodapé). | navegador |
| REQ-007 | Ver senha | CA-007: todo campo de senha das telas de entrada (login, ativação e nova senha) tem botão que mostra e esconde a senha, com `aria-label` e `aria-pressed`. | navegador |
| REQ-008 | Formulário da empresa | CA-008: onboarding e "Empresa e acesso" não perguntam funcionários nem onde emite nota. Valores já gravados ficam como estão. | navegador |
| REQ-009 | Preço à vista | CA-009: o plano custa R$ 1.890,00 por ano; "Abertura de empresa" sai do incluso e dos termos; sem aviso de "valores de exemplo" no checkout. | teste do shared |
| REQ-010 | Termos e privacidade | CA-010: a política não cita funcionários e tem Filipe Amorim como encarregado; os termos não incluem abertura de empresa. | leitura do texto |
| REQ-012 | Anexos da guia | CA-012: "Publicar guia" aceita até 10 PDFs opcionais de informação adicional; o cliente baixa cada um na aba Guias; a equipe vê na ficha; remover a guia apaga os anexos; um anexo não vira outra guia. Vale para todo tipo de guia; não vai no e-mail. | `portal.test.ts`, `serialize.test.ts`, `portal.e2e-spec.ts` |
| REQ-011 | Sem funcionários e folha | CA-011: "Sobre" sem "empresa com equipe"; checklist do admin sem filtro de funcionários; ficha do cliente sem funcionários e notas; listas de documentos sem funcionários e folha; modelo `tpl_folha` desativado por migration; diagnóstico fala em 4 perguntas. | lint, tsc, testes |

## Decisões
- O login é único (`/entrar`), então o "ver senha" vale para clientes e equipe.
- O schema do simulador continua aceitando as opções antigas, porque os leads gravados as usam; só o site deixou de oferecê-las.
- `hasEmployees` continua no schema do perfil e do checklist, porque há dados gravados com ele; a interface deixou de usar. O modelo `tpl_folha` é desativado (não apagado) pela migration `20261214000000_deactivate_payroll_checklist`.
- Parcelamento: segue a decisão 38 (juros pagos pelo cliente, calculados pelo Mercado Pago). O site não anuncia 12x R$ 169,90 até a Exactra decidir quem paga os juros.
- Os posts do blog sobre fator R e pró-labore citam folha de salários como conceito tributário e ficam como estão.
- Dicas dos novos perfis ("Microempreendedor" e "Ainda não tenho empresa") são texto provisório, a confirmar com a Exactra.

## Rastreabilidade
| Requisito | Código | Teste |
|---|---|---|
| REQ-001–004 | `packages/shared/src/simulator.ts`, `apps/web/src/config/simulator.ts` | `packages/shared/src/simulator.test.ts` |
| REQ-005, 006 | `apps/web/src/config/site.ts` | navegador |
| REQ-007 | `apps/web/src/components/auth/PasswordInput.tsx`, `AuthCard.tsx`, `config/auth.ts` | navegador |
| REQ-008 | `apps/web/src/components/portal/ProfileFields.tsx`, `config/portal.ts` | navegador |
| REQ-009 | `packages/shared/src/plans.config.ts`, `config/legal.ts` | `packages/shared/src/simulator.test.ts` |
| REQ-010 | `apps/web/src/config/legal.ts` | leitura |
| REQ-012 | `schema.prisma` (`StoredFile.attachmentOfId`), migration `20261219000000_guide_attachments`, `packages/shared/src/portal.ts` (`attachmentIds`, `attachments`), `admin-portal.controller.ts`, `serialize.ts`, `PublishGuide.tsx`, `Guides.tsx`, `CustomerFile.tsx`, `mock-portal.ts` | `portal.test.ts`, `serialize.test.ts`, `portal.e2e-spec.ts` |
| REQ-011 | `config/site.ts`, `config/blog.ts`, `config/admin-portal.ts`, `admin/portal/ChecklistTemplates.tsx`, `admin/portal/CustomerFile.tsx`, `packages/shared/src/content.ts`, `lib/api/mock-portal.ts`, migration | lint, tsc |
