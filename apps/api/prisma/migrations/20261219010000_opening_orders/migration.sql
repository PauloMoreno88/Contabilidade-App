-- Company opening sold on the site (docs/specs/abertura-online.md).
-- CreateEnum
CREATE TYPE "OpeningKind" AS ENUM ('MEI', 'TECNICO');

-- CreateEnum
CREATE TYPE "OpeningStatus" AS ENUM ('PENDING_PAYMENT', 'PAID', 'CANCELED');

-- CreateTable
CREATE TABLE "OpeningOrder" (
    "id" TEXT NOT NULL,
    "kind" "OpeningKind" NOT NULL,
    "amountCents" INTEGER NOT NULL,
    "status" "OpeningStatus" NOT NULL DEFAULT 'PENDING_PAYMENT',
    "method" "PaymentMethod" NOT NULL,
    "provider" "PaymentProviderId" NOT NULL DEFAULT 'MERCADO_PAGO',
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "document" TEXT NOT NULL,
    "consentAt" TIMESTAMP(3) NOT NULL,
    "leadId" TEXT,
    "contractId" TEXT,
    "statusToken" TEXT NOT NULL,
    "mercadoPagoPreferenceId" TEXT,
    "mercadoPagoPaymentId" TEXT,
    "paidAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "OpeningOrder_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "OpeningOrder_contractId_key" ON "OpeningOrder"("contractId");

-- CreateIndex
CREATE UNIQUE INDEX "OpeningOrder_statusToken_key" ON "OpeningOrder"("statusToken");

-- CreateIndex
CREATE UNIQUE INDEX "OpeningOrder_mercadoPagoPreferenceId_key" ON "OpeningOrder"("mercadoPagoPreferenceId");

-- CreateIndex
CREATE UNIQUE INDEX "OpeningOrder_mercadoPagoPaymentId_key" ON "OpeningOrder"("mercadoPagoPaymentId");

-- CreateIndex
CREATE INDEX "OpeningOrder_status_createdAt_idx" ON "OpeningOrder"("status", "createdAt");

-- AddForeignKey
ALTER TABLE "OpeningOrder" ADD CONSTRAINT "OpeningOrder_leadId_fkey" FOREIGN KEY ("leadId") REFERENCES "Lead"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OpeningOrder" ADD CONSTRAINT "OpeningOrder_contractId_fkey" FOREIGN KEY ("contractId") REFERENCES "Contract"("id") ON DELETE SET NULL ON UPDATE CASCADE;
