import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  NotFoundException,
  Param,
  Post,
  Query,
  ServiceUnavailableException,
} from '@nestjs/common';
import { AllowAnonymous } from '@thallesp/nestjs-better-auth';
import { randomBytes } from 'node:crypto';
import {
  allowedPeriods,
  checkoutInstallments,
  checkoutTotalCents,
  createCheckoutSchema,
  normalizeTaxId,
  OPENING,
  planPriceCents,
  type CheckoutResponse,
  type ContractStatusResponse,
  type CreateCheckoutData,
  type OpeningKind,
  type OpeningStatusResponse,
} from '@exactra/shared';
import { prisma } from '../db.js';
import { webOrigin } from '../web-origin.js';
import { MercadoPagoProvider } from '../payments/mercado-pago.provider.js';
import { openingItem, openingRef, planItem } from '../payments/payment-provider.js';
import { CHECKOUT_LIMIT, RateLimit } from '../rate-limit.js';
import { ZodPipe } from '../zod.pipe.js';

@AllowAnonymous()
@Controller()
export class CheckoutController {
  constructor(private readonly mercadoPago: MercadoPagoProvider) {}

  @RateLimit(CHECKOUT_LIMIT)
  @Post('checkout/sessions')
  @HttpCode(201)
  async create(@Body(new ZodPipe(createCheckoutSchema)) input: CreateCheckoutData): Promise<CheckoutResponse> {
    const provider = this.mercadoPago;
    if (!provider.configured || (provider.liveMode && process.env.CHECKOUT_ENABLED !== 'true')) {
      throw new ServiceUnavailableException('Contratação online indisponível no momento.');
    }
    if (!allowedPeriods(input.method).includes(input.period)) {
      throw new BadRequestException('O plano é vendido só como contrato anual.');
    }
    const lead = input.leadId ? await prisma.lead.findUnique({ where: { id: input.leadId } }) : null;
    if (input.product === 'opening') return this.createOpening(input, input.opening!, lead?.id ?? null);

    const { customer } = input;
    const document = normalizeTaxId(customer.document);
    const opening = input.product === 'plan_opening' ? input.opening! : null;
    // A returning customer (same CPF/CNPJ and e-mail, already with a login) keeps the same company,
    // so the new contract shows up in the customer area they already use.
    const returning = await prisma.customer.findFirst({
      where: { document, email: { equals: customer.email, mode: 'insensitive' }, deactivatedAt: null, members: { some: {} } },
      orderBy: { createdAt: 'desc' },
    });
    const contract = await prisma.contract.create({
      data: {
        plan: input.plan,
        period: input.period,
        method: input.method,
        provider: 'MERCADO_PAGO',
        // With the opening, one payment covers both: the contract holds the total.
        amountCents: checkoutTotalCents(input.product, input.plan, input.paymentPlan),
        statusToken: randomBytes(24).toString('base64url'),
        customer: returning
          ? { connect: { id: returning.id } }
          : { create: { name: customer.name, email: customer.email, phone: customer.phone, document, consentAt: new Date(), leadId: lead?.id } },
        ...(opening && {
          opening: {
            create: {
              kind: opening,
              amountCents: OPENING.priceCents,
              method: input.method,
              name: customer.name,
              email: customer.email,
              phone: customer.phone,
              document,
              consentAt: new Date(),
              leadId: lead?.id,
              statusToken: randomBytes(24).toString('base64url'),
            },
          },
        }),
      },
      include: { opening: true },
    });
    // The checkout consent is new for this purchase too.
    if (returning) await prisma.customer.update({ where: { id: returning.id }, data: { consentAt: new Date() } });

    try {
      const query = `contract=${contract.id}&token=${contract.statusToken}`;
      const planCents = planPriceCents(input.plan, input.paymentPlan);
      const session = await provider.createCheckout({
        reference: contract.id,
        items: [planItem(input.plan, contract.period, planCents), ...(opening ? [openingItem(opening)] : [])],
        installments: checkoutInstallments(input.product, input.paymentPlan),
        cardOnly: input.paymentPlan === 'installments',
        customer: { name: customer.name, email: customer.email },
        successUrl: `${webOrigin()}/checkout/status?${query}`,
        cancelUrl: `${webOrigin()}/checkout?cancelado=1&plan=${contract.plan}${opening ? `&produto=abertura-plano&tipo=${opening.toLowerCase()}` : ''}`,
      });
      await prisma.contract.update({ where: { id: contract.id }, data: { mercadoPagoPreferenceId: session.sessionId } });
      return { contractId: contract.id, openingId: contract.opening?.id ?? null, checkoutUrl: session.url, statusToken: contract.statusToken };
    } catch (err) {
      if (contract.opening) await prisma.openingOrder.delete({ where: { id: contract.opening.id } });
      await prisma.contract.delete({ where: { id: contract.id } });
      if (!returning) await prisma.customer.delete({ where: { id: contract.customerId } });
      throw err;
    }
  }

  /** Only the opening: no customer, no contract, so no customer area (docs/specs/abertura-online.md). */
  private async createOpening(input: CreateCheckoutData, kind: OpeningKind, leadId: string | null): Promise<CheckoutResponse> {
    const { customer } = input;
    const order = await prisma.openingOrder.create({
      data: {
        kind,
        amountCents: OPENING.priceCents,
        method: input.method,
        name: customer.name,
        email: customer.email,
        phone: customer.phone,
        document: normalizeTaxId(customer.document),
        consentAt: new Date(),
        leadId,
        statusToken: randomBytes(24).toString('base64url'),
      },
    });
    try {
      const session = await this.mercadoPago.createCheckout({
        reference: openingRef(order.id),
        items: [openingItem(kind)],
        installments: checkoutInstallments('opening', 'installments'),
        customer: { name: customer.name, email: customer.email },
        successUrl: `${webOrigin()}/checkout/status?opening=${order.id}&token=${order.statusToken}`,
        cancelUrl: `${webOrigin()}/checkout?cancelado=1&produto=abertura&tipo=${kind.toLowerCase()}`,
      });
      await prisma.openingOrder.update({ where: { id: order.id }, data: { mercadoPagoPreferenceId: session.sessionId } });
      return { contractId: null, openingId: order.id, checkoutUrl: session.url, statusToken: order.statusToken };
    } catch (err) {
      await prisma.openingOrder.delete({ where: { id: order.id } });
      throw err;
    }
  }

  @Get('openings/:id/status')
  async openingStatus(@Param('id') id: string, @Query('token') token?: string): Promise<OpeningStatusResponse> {
    const o = token ? await prisma.openingOrder.findFirst({ where: { id, statusToken: token, contractId: null } }) : null;
    if (!o) throw new NotFoundException();
    return { openingId: o.id, kind: o.kind, status: o.status, method: o.method };
  }

  @Get('contracts/:id/status')
  async status(@Param('id') id: string, @Query('token') token?: string): Promise<ContractStatusResponse> {
    const c = token ? await prisma.contract.findFirst({ where: { id, statusToken: token }, include: { opening: true } }) : null;
    if (!c) throw new NotFoundException();
    const opening = c.opening && { kind: c.opening.kind, status: c.opening.status };
    return { contractId: c.id, status: c.status, method: c.method, provider: c.provider, plan: c.plan, period: c.period, opening };
  }
}
