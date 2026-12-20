import {
  calculateSimulation,
  createCheckoutSchema,
  createLeadSchema,
  type AdminContractsQuery,
  type AdminLeadsQuery,
  type AdminOpeningRow,
  type ContractStatus,
  type CreateCheckoutInput,
  type CreateLeadInput,
} from "@exactra/shared";
import { ApiError, type Api } from "./http";
import { mockContract, mockContracts, mockContractsCsv, mockLeads, mockMetrics } from "./mock-admin";
import { mockPortalApi } from "./mock-portal";

/**
 * In-browser stand-in for apps/api, enabled with NEXT_PUBLIC_USE_MOCK=true.
 * Validates input with the same zod schemas the API uses. Contracts live in
 * sessionStorage so the status page can read them after the fake Mercado Pago redirect.
 */

const delay = (ms = 400) => new Promise((r) => setTimeout(r, ms));
const id = (prefix: string) => `${prefix}_${Math.random().toString(36).slice(2, 10)}`;

type MockContract = { input: CreateCheckoutInput; token: string; polls: number };
const contractKey = (contractId: string) => `mock-contract:${contractId}`;

/** Fake webhook: confirms after a couple of polls. */
function mockStatus(c: MockContract): ContractStatus {
  return c.polls >= 2 ? "ACTIVE" : "PENDING_PAYMENT";
}

const baseMockApi = {
  async createLead(input: CreateLeadInput) {
    createLeadSchema.parse(input);
    await delay();
    return { id: id("lead"), result: calculateSimulation(input.answers) };
  },

  async createCheckout(input: CreateCheckoutInput) {
    createCheckoutSchema.parse(input);
    await delay(800);
    const token = id("tok");
    if (input.product === "opening") {
      const openingId = id("opn");
      sessionStorage.setItem(contractKey(openingId), JSON.stringify({ input, token, polls: 0 } satisfies MockContract));
      return { contractId: null, openingId, checkoutUrl: `${window.location.origin}/checkout/status?opening=${openingId}&token=${token}`, statusToken: token };
    }
    const contractId = id("ctr");
    sessionStorage.setItem(contractKey(contractId), JSON.stringify({ input, token, polls: 0 } satisfies MockContract));
    // The real API returns the Mercado Pago link, which then redirects to this same status page.
    const checkoutUrl = `${window.location.origin}/checkout/status?contract=${contractId}&token=${token}`;
    return { contractId, openingId: input.product === "plan_opening" ? id("opn") : null, checkoutUrl, statusToken: token };
  },

  async getOpeningStatus(openingId: string, token: string) {
    await delay(300);
    const raw = sessionStorage.getItem(contractKey(openingId));
    const c = raw ? (JSON.parse(raw) as MockContract) : null;
    if (!c || c.token !== token || !c.input.opening) throw new ApiError(404, "Not Found");
    c.polls++;
    sessionStorage.setItem(contractKey(openingId), JSON.stringify(c));
    return { openingId, kind: c.input.opening, status: c.polls >= 2 ? ("PAID" as const) : ("PENDING_PAYMENT" as const), method: c.input.method };
  },

  async adminOpenings(): Promise<AdminOpeningRow[]> {
    await delay(300);
    const day = (d: number) => new Date(Date.now() - d * 86400_000).toISOString();
    return [
      { id: "opn_1", kind: "MEI", status: "PAID", method: "PIX", amountCents: 20990, name: "Carla Mendes", email: "carla@exemplo.com", phone: "21988887777", document: "52998224725", contractId: null, paidAt: day(1), createdAt: day(1) },
      { id: "opn_2", kind: "TECNICO", status: "PAID", method: "CARD", amountCents: 20990, name: "Rafael Lima", email: "rafael@exemplo.com", phone: "11977776666", document: "52998224725", contractId: "ctr_9", paidAt: day(3), createdAt: day(3) },
      { id: "opn_3", kind: "MEI", status: "PENDING_PAYMENT", method: "BOLETO", amountCents: 20990, name: "Bruno Alves", email: "bruno@exemplo.com", phone: "31966665555", document: "52998224725", contractId: null, paidAt: null, createdAt: day(0) },
    ];
  },

  async getContractStatus(contractId: string, token: string) {
    await delay(300);
    const raw = sessionStorage.getItem(contractKey(contractId));
    const c = raw ? (JSON.parse(raw) as MockContract) : null;
    if (!c || c.token !== token) throw new ApiError(404, "Not Found");
    c.polls++;
    sessionStorage.setItem(contractKey(contractId), JSON.stringify(c));
    const { plan, period, method } = c.input;
    const opening = c.input.product === "plan_opening" && c.input.opening ? { kind: c.input.opening, status: mockStatus(c) === "ACTIVE" ? ("PAID" as const) : ("PENDING_PAYMENT" as const) } : null;
    return { contractId, status: mockStatus(c), plan, period, method, provider: "MERCADO_PAGO" as const, opening };
  },

  async adminMetrics() {
    await delay(300);
    return mockMetrics();
  },

  async adminContracts(query: AdminContractsQuery = {}) {
    await delay(300);
    return mockContracts(query);
  },

  async adminContract(contractId: string) {
    await delay(300);
    const c = mockContract(contractId);
    if (!c) throw new ApiError(404, "Not Found");
    return c;
  },

  async adminLeads(query: AdminLeadsQuery = {}) {
    await delay(300);
    return mockLeads(query);
  },

  async adminContractsCsv(query: AdminContractsQuery = {}) {
    await delay(300);
    return mockContractsCsv(query);
  },
};

export const mockApi: Api = {
  ...baseMockApi, ...mockPortalApi,
  async adminEmailRecipients() { return [{ id: "demo", name: "Cliente de demonstração", email: "cliente@example.com" }]; },
  async adminEmailHistory(page = 1) { return { items: [], total: 0, page, pageSize: 20 }; },
  async adminEmailCampaign() { throw new Error("Envio não encontrado no modo de demonstração."); },
  async adminSendEmail() { throw new Error("Envio de e-mail indisponível no modo de demonstração."); },
};
