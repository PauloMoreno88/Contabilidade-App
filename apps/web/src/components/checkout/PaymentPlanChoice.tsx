"use client";

import { CURRENT_PLAN, installmentCents, PAYMENT_PLANS, planPriceCents, type PaymentPlan } from "@exactra/shared";
import { paymentPlanCopy } from "@/config/checkout";
import { formatBRLExact } from "@/lib/format";

/** 12 fixed card installments or the lower upfront price (docs/specs/preco-parcelado.md). `extraCents` adds the opening. */
export function PaymentPlanChoice({ value, onChange, extraCents = 0 }: { value: PaymentPlan; onChange: (p: PaymentPlan) => void; extraCents?: number }) {
  const plan = CURRENT_PLAN.id;
  const installment = formatBRLExact(installmentCents(plan) + Math.floor(extraCents / CURRENT_PLAN.installments.count));
  const upfront = formatBRLExact(planPriceCents(plan, "upfront") + extraCents);
  return (
    <div className="grid gap-2.5 sm:grid-cols-2">
      {PAYMENT_PLANS.map((p) => {
        const c = paymentPlanCopy[p];
        const checked = value === p;
        return (
          <label key={p} className={`flex cursor-pointer items-start gap-3 rounded-[14px] border bg-surface p-4 ${checked ? "border-navy ring-1 ring-navy" : "border-line hover:border-navy/40"}`}>
            <input type="radio" name="paymentPlan" checked={checked} onChange={() => onChange(p)} className="mt-1 size-4 shrink-0 accent-brand" />
            <span>
              <span className="block font-semibold tabular-nums">{c.label(installment, upfront)}</span>
              <span className="mt-0.5 block text-[0.86rem] text-muted">{c.hint(formatBRLExact(planPriceCents(plan, "installments") + extraCents))}</span>
            </span>
          </label>
        );
      })}
    </div>
  );
}
