import { BadRequestException, Controller, Headers, HttpCode, Post, Query, Req } from '@nestjs/common';
import { AllowAnonymous } from '@thallesp/nestjs-better-auth';
import type { Request } from 'express';
import { prisma } from '../db.js';
import type { Prisma } from '../generated/prisma/client.js';
import { parseOpeningRef, type PaymentEvent, type VerifiedWebhook } from '../payments/payment-provider.js';
import { InvalidMercadoPagoNotification, MercadoPagoProvider } from '../payments/mercado-pago.provider.js';
import { notifyActivation, notifyOpeningPaid, sendPaymentAlert, type PaymentAlert } from '../notifications.js';
import { applyOpeningEvent, applyPaymentEvent } from './contract-lifecycle.js';

@AllowAnonymous()
@Controller('webhooks')
export class WebhookController {
  constructor(private readonly mercadoPago: MercadoPagoProvider) {}

  @Post('mercado-pago')
  @HttpCode(200)
  async mercadoPagoWebhook(
    @Req() req: Request & { rawBody?: Buffer },
    @Headers('x-signature') signature?: string,
    @Headers('x-request-id') requestId?: string,
    @Query('data.id') dataId?: string,
  ) {
    let hook: VerifiedWebhook;
    try {
      hook = await this.mercadoPago.verifyWebhook(req.rawBody ?? Buffer.alloc(0), signature ?? '', requestId, dataId);
    } catch (err) {
      if (err instanceof InvalidMercadoPagoNotification) throw new BadRequestException('Invalid signature or notification');
      throw err; // A payment API outage must return 5xx so Mercado Pago retries.
    }
    return this.process(hook);
  }

  private async process(hook: VerifiedWebhook) {
    const openingId = hook.event ? parseOpeningRef(hook.event.contractId) : null;
    const { apply, alert } = !hook.event ? { apply: false, alert: null } : openingId ? await this.reviewOpening(openingId, hook.event) : await this.review(hook.event);
    // Recording the event and applying it share one transaction: a duplicate delivery skips on the
    // unique eventId and changes nothing;
    // a failure rolls back so Mercado Pago retries.
    const result = await prisma.$transaction(async (tx) => {
      const { count } = await tx.webhookEvent.createMany({
        data: { eventId: hook.id, type: hook.type, payload: hook.payload as Prisma.InputJsonObject },
        skipDuplicates: true,
      });
      if (count === 0) return { duplicate: true, activated: null, openingPaid: null };
      if (!apply) return { duplicate: false, activated: null, openingPaid: null };
      if (openingId) {
        const openingPaid = await applyOpeningEvent(tx, openingId, hook.event!);
        // Reviewed as payable, but another payment got there first (two approved almost together): warn a person.
        const lostRace = !openingPaid && hook.event!.type === 'prepaid.paid';
        return { duplicate: false, activated: null, openingPaid, lostRace };
      }
      const activated = await applyPaymentEvent(tx, hook.event!);
      const opening = activated ? await tx.openingOrder.findUnique({ where: { contractId: activated }, select: { id: true } }) : null;
      return { duplicate: false, activated, openingPaid: opening?.id ?? null };
    });
    if (result.activated) await notifyActivation(result.activated);
    if (result.openingPaid) await notifyOpeningPaid(result.openingPaid);
    if (alert && !result.duplicate) await sendPaymentAlert(alert);
    if ('lostRace' in result && result.lostRace && hook.event?.type === 'prepaid.paid') {
      await sendPaymentAlert({ reason: 'PAYMENT_NOT_NEEDED', contractId: hook.event.contractId, paymentId: hook.event.mercadoPagoPaymentId, amountCents: hook.event.amountCents });
    }
    return result.duplicate ? { received: true, duplicate: true } : { received: true };
  }

  /** Same as review, for an opening bought alone. */
  private async reviewOpening(openingId: string, ev: PaymentEvent): Promise<{ apply: boolean; alert: PaymentAlert | null }> {
    const base = { contractId: ev.contractId, paymentId: ev.mercadoPagoPaymentId };
    if (ev.type === 'payment.attention') return { apply: false, alert: { reason: ev.reason, ...base } };
    const order = await prisma.openingOrder.findFirst({ where: { id: openingId, contractId: null } });
    if (ev.type === 'payment.reversed') {
      const paid = order?.mercadoPagoPaymentId === ev.mercadoPagoPaymentId;
      return { apply: paid, alert: { reason: paid ? ev.reason : 'REVERSAL_NOT_APPLIED', ...base } };
    }
    const matches = order?.provider === ev.provider && order.amountCents === ev.amountCents;
    const reason = !matches ? 'PAYMENT_MISMATCH' : order.status !== 'PENDING_PAYMENT' ? 'PAYMENT_NOT_NEEDED' : null;
    return { apply: !reason, alert: reason && { reason, ...base, amountCents: ev.amountCents } };
  }

  /** Decides whether an event may change the contract, and whether the Exactra team must look at it. */
  private async review(ev: PaymentEvent): Promise<{ apply: boolean; alert: PaymentAlert | null }> {
    if (ev.type === 'payment.attention') {
      return { apply: false, alert: { reason: ev.reason, contractId: ev.contractId, paymentId: ev.mercadoPagoPaymentId } };
    }
    if (ev.type === 'payment.reversed') {
      // A contract paid twice stays active when the extra payment is the one refunded.
      const paid = await prisma.payment.count({ where: { contractId: ev.contractId, mercadoPagoPaymentId: ev.mercadoPagoPaymentId } });
      const reason = paid ? ev.reason : 'REVERSAL_NOT_APPLIED';
      return { apply: Boolean(paid), alert: { reason, contractId: ev.contractId, paymentId: ev.mercadoPagoPaymentId } };
    }
    const contract = await prisma.contract.findUnique({ where: { id: ev.contractId } });
    const matches = contract?.provider === ev.provider && contract.amountCents === ev.amountCents;
    // The money is already in: a 4xx would only make Mercado Pago retry, so warn a person instead.
    const reason = !matches ? 'PAYMENT_MISMATCH' : contract.status !== 'PENDING_PAYMENT' ? 'PAYMENT_NOT_NEEDED' : null;
    return {
      apply: !reason,
      alert: reason && { reason, contractId: ev.contractId, paymentId: ev.mercadoPagoPaymentId, amountCents: ev.amountCents },
    };
  }
}
