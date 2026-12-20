import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { prisma } from './db.js';

/** The privacy policy (apps/web/src/config/legal.ts) promises simulator data is kept for up to 1 month. */
export const LEAD_RETENTION_DAYS = 30;

/**
 * Daily job that deletes simulator leads older than LEAD_RETENTION_DAYS that never became a customer.
 * Leads linked to a customer stay: they belong to the contract record.
 * Company openings canceled without ever being paid follow the same rule (docs/specs/abertura-online.md);
 * paid ones stay as the record of the sale.
 */
@Injectable()
export class LeadRetentionJob {
  private readonly log = new Logger(LeadRetentionJob.name);

  // Same in-process cron caveat as ExpiryJob.
  @Cron('0 3 * * *', { timeZone: 'America/Sao_Paulo' })
  async daily() {
    const r = await this.run();
    this.log.log(`deleted=${r.deleted} openingsDeleted=${r.openingsDeleted}`);
  }

  async run(now = new Date()) {
    const { count: deleted } = await prisma.lead.deleteMany({
      where: { createdAt: { lt: new Date(now.getTime() - LEAD_RETENTION_DAYS * 86400_000) }, customers: { none: {} } },
    });
    const { count: openingsDeleted } = await prisma.openingOrder.deleteMany({
      where: { status: 'CANCELED', paidAt: null, mercadoPagoPaymentId: null, updatedAt: { lt: new Date(now.getTime() - LEAD_RETENTION_DAYS * 86400_000) } },
    });
    return { deleted, openingsDeleted };
  }
}
