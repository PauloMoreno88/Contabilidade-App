import { createHmac } from 'node:crypto';
import request from 'supertest';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { adminOpeningsSchema, OPENING, planPriceCents } from '@exactra/shared';
import { ExpiryJob } from '../src/contracts/expiry.job.js';
import { LeadRetentionJob } from '../src/lead-retention.job.js';
import { prisma } from '../src/db.js';
import { sendEmail } from '../src/email.js';
import { createApp } from './app.js';
import { seedAdmin } from '../src/seed-admin.js';

vi.mock('../src/email.js', () => ({ sendEmail: vi.fn(async () => {}) }));
const sent = vi.mocked(sendEmail);
const toTeam = () => sent.mock.calls.map(([e]) => e).filter((e) => e.to === 'equipe@exactra.test').map((e) => e.subject);
const toBuyer = (email: string) => sent.mock.calls.map(([e]) => e).filter((e) => e.to === email).map((e) => e.subject);

const secret = 'mp_test_webhook_secret';
let person = 0;
const customer = () => ({ name: 'Ana Abertura', email: `abertura${++person}@ex.com`, phone: '21988887777', document: '123.456.789-09' });

/** Company opening sold on the site (docs/specs/abertura-online.md, REQ-A01 to A06). */
describe('company opening checkout (e2e)', () => {
  let app: NestExpressApplication;
  let fetchMock: ReturnType<typeof vi.fn>;
  let preferenceNumber = 0;
  let payment: { id: number; status: string; external_reference: string; transaction_amount: number; payment_type_id: string };

  beforeAll(async () => {
    process.env.MERCADO_PAGO_ACCESS_TOKEN = 'APP_USR_test';
    process.env.MERCADO_PAGO_WEBHOOK_SECRET = secret;
    process.env.MERCADO_PAGO_MODE = 'test';
    process.env.ADMIN_NOTIFY_EMAIL = 'equipe@exactra.test';
    fetchMock = vi.fn(async (url: string) => new Response(JSON.stringify(url.endsWith('/checkout/preferences')
      ? { id: `pref_opening_${++preferenceNumber}`, init_point: `https://www.mercadopago.com.br/checkout/v1/redirect?pref_id=pref_opening_${preferenceNumber}` }
      : payment), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    app = await createApp();
  });
  afterAll(async () => {
    await app.close();
    vi.unstubAllGlobals();
    delete process.env.MERCADO_PAGO_ACCESS_TOKEN;
    delete process.env.MERCADO_PAGO_WEBHOOK_SECRET;
    delete process.env.MERCADO_PAGO_MODE;
    delete process.env.ADMIN_NOTIFY_EMAIL;
  });
  beforeEach(() => sent.mockClear());

  const http = () => request(app.getHttpServer());
  let client = 0;
  const checkout = (body: object) =>
    http().post('/checkout/sessions').set('X-Forwarded-For', `198.51.101.${++client}`).send({ plan: 'exactra', period: 'ANNUAL', method: 'PIX', consent: true, ...body });
  const webhook = (id: string) => {
    const ts = String(Date.now());
    const hash = createHmac('sha256', secret).update(`id:${id};request-id:req-op;ts:${ts};`).digest('hex');
    return http().post(`/webhooks/mercado-pago?data.id=${id}&type=payment`).set('x-signature', `ts=${ts},v1=${hash}`).set('x-request-id', 'req-op').send({ type: 'payment', data: { id } });
  };
  let nextPayment = 700000;
  const deliver = (reference: string, state: string, amountCents: number, id = ++nextPayment) => {
    payment = { id, status: state, external_reference: reference, transaction_amount: amountCents / 100, payment_type_id: 'bank_transfer' };
    return webhook(String(id));
  };
  const lastPreference = () => JSON.parse(fetchMock.mock.calls.at(-1)![1].body);
  const opening = (id: string) => prisma.openingOrder.findUniqueOrThrow({ where: { id } });

  it('refuses an opening product without the kind of opening', async () => {
    await checkout({ product: 'opening', customer: customer() }).expect(400);
  });

  it('sells the opening alone without a customer or a contract, and confirms it once by webhook', async () => {
    const buyer = customer();
    const customers = await prisma.customer.count();
    const contracts = await prisma.contract.count();
    const { body } = await checkout({ product: 'opening', opening: 'MEI', customer: buyer }).expect(201);
    expect(body).toMatchObject({ contractId: null, openingId: expect.any(String) });
    expect(await prisma.customer.count()).toBe(customers);
    expect(await prisma.contract.count()).toBe(contracts);

    const pref = lastPreference();
    expect(pref.external_reference).toBe(`opening:${body.openingId}`);
    expect(pref.items).toEqual([expect.objectContaining({ title: 'Abertura de MEI', unit_price: OPENING.priceCents / 100 })]);
    expect(pref.payment_methods.installments).toBe(12);
    expect(pref.back_urls.success).toContain(`/checkout/status?opening=${body.openingId}&token=${body.statusToken}`);

    const status = await http().get(`/openings/${body.openingId}/status`).query({ token: body.statusToken }).expect(200);
    expect(status.body).toMatchObject({ kind: 'MEI', status: 'PENDING_PAYMENT' });
    await http().get(`/openings/${body.openingId}/status`).query({ token: 'wrong' }).expect(404);

    const id = ++nextPayment;
    await deliver(`opening:${body.openingId}`, 'approved', OPENING.priceCents, id).expect(200);
    const dup = await deliver(`opening:${body.openingId}`, 'approved', OPENING.priceCents, id).expect(200);
    expect(dup.body.duplicate).toBe(true);
    expect(await opening(body.openingId)).toMatchObject({ status: 'PAID', method: 'PIX', mercadoPagoPaymentId: String(id) });
    expect(toBuyer(buyer.email)).toEqual([expect.stringContaining('Recebemos o pagamento da abertura de mei')]);
    expect(toTeam()).toEqual([expect.stringContaining('Nova abertura paga: Abertura de MEI')]);
    // Still no customer area for this person.
    expect(await prisma.customer.count({ where: { email: buyer.email } })).toBe(0);
    expect(await prisma.user.count({ where: { email: buyer.email } })).toBe(0);
  });

  it('warns and does not confirm when the amount differs, and cancels on a refund of the paying payment', async () => {
    const { body } = await checkout({ product: 'opening', opening: 'TECNICO', customer: customer() }).expect(201);
    await deliver(`opening:${body.openingId}`, 'approved', 100).expect(200);
    expect((await opening(body.openingId)).status).toBe('PENDING_PAYMENT');
    expect(toTeam()).toEqual([expect.stringContaining('não confere')]);

    sent.mockClear();
    const id = ++nextPayment;
    await deliver(`opening:${body.openingId}`, 'approved', OPENING.priceCents, id).expect(200);
    // A refund of another payment changes nothing.
    await deliver(`opening:${body.openingId}`, 'refunded', OPENING.priceCents).expect(200);
    expect((await opening(body.openingId)).status).toBe('PAID');
    await deliver(`opening:${body.openingId}`, 'refunded', OPENING.priceCents, id).expect(200);
    expect((await opening(body.openingId)).status).toBe('CANCELED');
    expect(toTeam()).toEqual(expect.arrayContaining([expect.stringContaining('Reembolso sem mudança'), expect.stringContaining('Pagamento reembolsado')]));
  });

  it('sells the opening with the plan in one payment and activates both', async () => {
    const buyer = customer();
    const { body } = await checkout({ product: 'plan_opening', opening: 'TECNICO', customer: buyer }).expect(201);
    const total = planPriceCents('exactra', 'installments') + OPENING.priceCents;
    const pref = lastPreference();
    expect(pref.external_reference).toBe(body.contractId);
    expect(pref.items.map((i: { unit_price: number }) => i.unit_price)).toEqual([planPriceCents('exactra', 'installments') / 100, OPENING.priceCents / 100]);
    const contract = await prisma.contract.findUniqueOrThrow({ where: { id: body.contractId }, include: { opening: true } });
    expect(contract.amountCents).toBe(total);
    expect(contract.opening).toMatchObject({ id: body.openingId, kind: 'TECNICO', amountCents: OPENING.priceCents, status: 'PENDING_PAYMENT' });

    await deliver(body.contractId, 'approved', total).expect(200);
    expect((await prisma.contract.findUniqueOrThrow({ where: { id: body.contractId } })).status).toBe('ACTIVE');
    expect((await opening(body.openingId)).status).toBe('PAID');
    expect(toTeam()).toEqual(expect.arrayContaining([expect.stringContaining('Nova abertura paga: Abertura de CNPJ técnico')]));
    // The renewal charges only the plan: the opening is a one-off.
    expect(planPriceCents('exactra', 'installments')).toBeLessThan(total);
  });

  it('lists the openings for the team and cancels the abandoned ones', async () => {
    const { body } = await checkout({ product: 'opening', opening: 'MEI', customer: customer() }).expect(201);
    await seedAdmin('aberturas@exactra.test', 'senha-forte-789');
    const signIn = await http().post('/api/auth/sign-in/email').send({ email: 'aberturas@exactra.test', password: 'senha-forte-789' }).expect(200);
    const adminCookie = signIn.headers['set-cookie']![0].split(';')[0];
    const list = adminOpeningsSchema.parse((await http().get('/admin/openings').set('Cookie', adminCookie).expect(200)).body);
    expect(list.some((o) => o.id === body.openingId && o.status === 'PENDING_PAYMENT')).toBe(true);
    expect(list.findIndex((o) => o.status === 'PAID')).toBeLessThan(list.findIndex((o) => o.status === 'PENDING_PAYMENT'));

    await prisma.openingOrder.update({ where: { id: body.openingId }, data: { createdAt: new Date(Date.now() - 9 * 86400_000) } });
    const { abandonedOpenings } = await app.get(ExpiryJob).run();
    expect(abandonedOpenings).toBeGreaterThanOrEqual(1);
    expect((await opening(body.openingId)).status).toBe('CANCELED');
  });

  it('with the plan: refuses the plan price alone, sends the opening e-mails once, and a refund cancels both', async () => {
    const { body } = await checkout({ product: 'plan_opening', opening: 'MEI', customer: customer() }).expect(201);
    const total = planPriceCents('exactra', 'installments') + OPENING.priceCents;
    // Paying only the plan does not activate a combined purchase.
    await deliver(body.contractId, 'approved', planPriceCents('exactra', 'installments')).expect(200);
    expect((await prisma.contract.findUniqueOrThrow({ where: { id: body.contractId } })).status).toBe('PENDING_PAYMENT');
    expect(toTeam()).toEqual([expect.stringContaining('não confere')]);

    sent.mockClear();
    const id = ++nextPayment;
    await deliver(body.contractId, 'approved', total, id).expect(200);
    await deliver(body.contractId, 'approved', total, id).expect(200); // repeated delivery
    expect(toTeam().filter((s) => s.includes('Nova abertura paga'))).toHaveLength(1);

    await deliver(body.contractId, 'charged_back', total, id).expect(200);
    expect((await prisma.contract.findUniqueOrThrow({ where: { id: body.contractId } })).status).toBe('CANCELED');
    expect((await opening(body.openingId)).status).toBe('CANCELED');
    // The status page of a combined purchase is the contract's, and it names the opening.
    await http().get(`/openings/${body.openingId}/status`).query({ token: body.statusToken }).expect(404);
    const status = await http().get(`/contracts/${body.contractId}/status`).query({ token: body.statusToken }).expect(200);
    expect(status.body.opening).toEqual({ kind: 'MEI', status: 'CANCELED' });
  });

  it('cancels an opening bought alone on a chargeback', async () => {
    const { body } = await checkout({ product: 'opening', opening: 'MEI', customer: customer() }).expect(201);
    const id = ++nextPayment;
    await deliver(`opening:${body.openingId}`, 'approved', OPENING.priceCents, id).expect(200);
    await deliver(`opening:${body.openingId}`, 'charged_back', OPENING.priceCents, id).expect(200);
    expect((await opening(body.openingId)).status).toBe('CANCELED');
  });

  it('keeps the openings list for the team only', async () => {
    await http().get('/admin/openings').expect(401);
  });

  it('deletes openings canceled without payment after 30 days and keeps the paid ones', async () => {
    const unpaid = (await checkout({ product: 'opening', opening: 'MEI', customer: customer() }).expect(201)).body.openingId as string;
    const paid = (await checkout({ product: 'opening', opening: 'MEI', customer: customer() }).expect(201)).body.openingId as string;
    const id = ++nextPayment;
    await deliver(`opening:${paid}`, 'approved', OPENING.priceCents, id).expect(200);
    await deliver(`opening:${paid}`, 'refunded', OPENING.priceCents, id).expect(200); // canceled after being paid
    const old = new Date(Date.now() - 31 * 86400_000);
    await prisma.openingOrder.update({ where: { id: unpaid }, data: { status: 'CANCELED' } });
    await prisma.$executeRaw`UPDATE "OpeningOrder" SET "updatedAt" = ${old} WHERE "id" IN (${unpaid}, ${paid})`;
    const { openingsDeleted } = await app.get(LeadRetentionJob).run();
    expect(openingsDeleted).toBeGreaterThanOrEqual(1);
    expect(await prisma.openingOrder.count({ where: { id: unpaid } })).toBe(0);
    expect(await prisma.openingOrder.count({ where: { id: paid } })).toBe(1);
  });
});
