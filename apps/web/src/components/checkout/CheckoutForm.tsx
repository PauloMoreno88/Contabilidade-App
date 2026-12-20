"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Info, ShieldCheck } from "lucide-react";
import {
  checkoutTotalCents,
  CHECKOUT_PRODUCTS,
  CONTRACT_PERIOD,
  createCheckoutSchema,
  CURRENT_PLAN,
  normalizeTaxId,
  OPENING,
  OPENING_KINDS,
  PRICES_ARE_PLACEHOLDER,
  planPriceCents,
  type CheckoutProduct,
  type OpeningKind,
  type PaymentPlan,
} from "@exactra/shared";
import { CHECKOUT_ENABLED, checkoutCopy as copy, MERCADO_PAGO, productParams } from "@/config/checkout";
import { whatsappLink } from "@/config/site";
import { api } from "@/lib/api";
import { formatBRLExact } from "@/lib/format";
import { PaymentPlanChoice } from "./PaymentPlanChoice";

type Field = keyof typeof copy.errors;

export function CheckoutForm() {
  const params = useSearchParams();
  const leadId = params.get("lead") ?? undefined;
  const canceled = params.get("cancelado") === "1";

  // A single plan on sale (docs/plano.md, decision 20); ?plan= in old links is ignored.
  const plan = CURRENT_PLAN;
  const [errors, setErrors] = useState<Partial<Record<Field, string>>>({});
  const [sending, setSending] = useState(false);

  // The buyer chooses the plan, the company opening, or both (docs/specs/abertura-online.md).
  const [product, setProduct] = useState<CheckoutProduct>(productParams[params.get("produto") ?? ""] ?? "plan");
  const kindParam = params.get("tipo")?.toUpperCase();
  const [opening, setOpening] = useState<OpeningKind | null>(OPENING_KINDS.find((k) => k === kindParam) ?? null);
  const [paymentPlan, setPaymentPlan] = useState<PaymentPlan>(params.get("pagamento") === "avista" ? "upfront" : "installments");
  const withOpening = product !== "plan";
  const withPlan = product !== "opening";
  // 12 fixed card installments or the lower upfront price (docs/specs/preco-parcelado.md).
  const total = checkoutTotalCents(product, plan.id, paymentPlan);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const text = (k: string) => String(form.get(k) ?? "").trim();
    const parsed = createCheckoutSchema.safeParse({
      product,
      opening: withOpening ? opening ?? undefined : undefined,
      paymentPlan,
      plan: plan.id,
      period: CONTRACT_PERIOD,
      // The buyer picks card, Pix or boleto at Mercado Pago; the webhook records the real method.
      method: "CARD",
      customer: {
        name: text("name"),
        email: text("email"),
        phone: text("phone").replace(/\D/g, ""),
        document: normalizeTaxId(text("document")),
      },
      leadId,
      consent: form.get("consent") === "on",
    });

    if (!parsed.success) {
      const next: Partial<Record<Field, string>> = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path.at(-1) as Field;
        if (key in copy.errors) next[key] = copy.errors[key];
      }
      setErrors(next);
      return;
    }

    setErrors({});
    setSending(true);
    try {
      const { checkoutUrl } = await api.createCheckout(parsed.data);
      window.location.assign(checkoutUrl);
    } catch {
      setErrors({ request: copy.errors.request });
      setSending(false);
    }
  }

  return (
    <form onSubmit={submit} onInput={() => setErrors({})} noValidate className="grid gap-10 lg:grid-cols-[1fr_340px] lg:items-start">
      <div>
        <h1 className="mb-8 text-[clamp(1.6rem,3vw,2.15rem)] font-semibold tracking-tight">{copy.title}</h1>
        {canceled && (
          <div role="status" className="mb-8 flex gap-3 rounded-[14px] border border-line bg-surface-2 p-4">
            <Info size={18} className="mt-0.5 shrink-0 text-brand" aria-hidden="true" />
            <div>
              <p className="font-medium">{copy.canceled.title}</p>
              <p className="mt-1 text-[0.88rem] text-muted">{copy.canceled.text}</p>
            </div>
          </div>
        )}

        <fieldset className="mb-8">
          <legend className="mb-3 text-[1.02rem] font-semibold">{copy.productTitle}</legend>
          <div className="grid gap-2.5">
            {CHECKOUT_PRODUCTS.map((p) => (
              <Choice key={p} name="product" checked={product === p} onChange={() => setProduct(p)} label={copy.products[p].label} hint={copy.products[p].hint}>
                <ProductPrice cents={checkoutTotalCents(p, plan.id, paymentPlan)} monthly={p !== "opening" && paymentPlan === "installments"} />
              </Choice>
            ))}
          </div>
        </fieldset>

        {withOpening && (
          <fieldset className="mb-8">
            <legend className="mb-3 text-[1.02rem] font-semibold">{copy.openingTitle}</legend>
            <div className="grid gap-2.5 sm:grid-cols-2">
              {OPENING_KINDS.map((k) => (
                <Choice key={k} name="opening" checked={opening === k} onChange={() => setOpening(k)} label={copy.openingKinds[k].label} hint={copy.openingKinds[k].hint} />
              ))}
            </div>
            {errors.opening && <p className="mt-1.5 text-[0.8rem] text-brand">{errors.opening}</p>}
            <p className="mt-2.5 text-[0.84rem] text-muted">{copy.openingNote}</p>
          </fieldset>
        )}

        <section aria-labelledby="checkout-method" className="mb-8">
          <h2 id="checkout-method" className="mb-3 text-[1.02rem] font-semibold">{copy.methodTitle}</h2>
          {withPlan ? (
            <>
              <PaymentPlanChoice value={paymentPlan} onChange={setPaymentPlan} extraCents={withOpening ? OPENING.priceCents : 0} />
              <p className="mt-2.5 text-[0.84rem] text-muted">{copy.mercadoPagoMethod}</p>
            </>
          ) : (
            <p className="text-[0.9rem] text-muted">{copy.openingMethod}</p>
          )}
        </section>

        <fieldset className="mb-6">
          <legend className="mb-3 text-[1.02rem] font-semibold">{copy.customerTitle}</legend>
          <div className="grid gap-x-4 sm:grid-cols-2">
            <Input name="name" autoComplete="name" error={errors.name} />
            <Input name="email" type="email" autoComplete="email" error={errors.email} />
            <Input name="phone" type="tel" inputMode="tel" autoComplete="tel" error={errors.phone} />
            <Input name="document" inputMode="numeric" error={errors.document} />
          </div>
          <label className="mt-2 flex items-start gap-2.5 text-[0.84rem] text-muted">
            <input type="checkbox" name="consent" className="mt-1 size-4 shrink-0 accent-brand" aria-invalid={!!errors.consent} />
            <span>
              {copy.consentStart}{" "}
              <Link href={copy.termsLink.href} target="_blank" className="underline hover:text-ink">{copy.termsLink.label}</Link>{" "}
              {copy.consent}{" "}
              <Link href={copy.consentLink.href} target="_blank" className="underline hover:text-ink">{copy.consentLink.label}</Link>.
            </span>
          </label>
          {errors.consent && <p className="mt-1 text-[0.8rem] text-brand">{errors.consent}</p>}
        </fieldset>
      </div>

      <aside className="rounded-[20px] border border-line bg-surface p-6 lg:sticky lg:top-6">
        <h2 className="mb-4 font-semibold">{copy.summaryTitle}</h2>
        <ul className="grid gap-1.5 text-[0.9rem] text-muted">
          {withPlan && (
            <li className="flex justify-between gap-3">
              <span>{plan.name}, {copy.contract.toLowerCase()}</span>
              <span className="tabular-nums">{formatBRLExact(planPriceCents(plan.id, paymentPlan))}</span>
            </li>
          )}
          {withOpening && (
            <li className="flex justify-between gap-3">
              <span>{opening ? OPENING.names[opening] : copy.openingTitle}, {copy.oneOff}</span>
              <span className="tabular-nums">{formatBRLExact(OPENING.priceCents)}</span>
            </li>
          )}
          <li>{MERCADO_PAGO}</li>
        </ul>
        <div className="mt-4 border-t border-line pt-4">
          <div className="text-[0.78rem] text-faint">{copy.totalNow}</div>
          {withPlan && paymentPlan === "installments" ? (
            <>
              <div className="mt-1 font-mono text-[1.9rem] font-semibold tabular-nums">12x {formatBRLExact(Math.floor(total / plan.installments.count))}</div>
              <p className="mt-1 text-[0.86rem] text-muted tabular-nums">{copy.inInstallments(formatBRLExact(total))}</p>
            </>
          ) : (
            <div className="mt-1 font-mono text-[1.9rem] font-semibold tabular-nums">{formatBRLExact(total)}</div>
          )}
          <p className="mt-3 text-[0.84rem] text-muted">{withPlan ? copy.annualNote : copy.openingOnlyNote}</p>
        </div>

        {CHECKOUT_ENABLED ? (
          <>
            {errors.request && <p role="alert" className="mt-4 text-[0.85rem] text-brand">{errors.request}</p>}
            <button type="submit" className="btn btn-primary mt-5 w-full" aria-busy={sending} disabled={sending}>
              {sending ? copy.submitting : copy.submit}
            </button>
          </>
        ) : (
          <div className="mt-5 rounded-lg bg-surface-2 p-4">
            <p className="font-medium">{copy.disabled.title}</p>
            <p className="mb-3 mt-1 text-[0.84rem] text-muted">{copy.disabled.text}</p>
            <a href={whatsappLink(copy.disabled.whatsappText(withPlan ? plan.name : (opening ? OPENING.names[opening] : copy.products.opening.label).toLowerCase()))} target="_blank" rel="noopener" className="btn btn-wa w-full">
              {copy.disabled.cta}
            </a>
          </div>
        )}

        <p className="mt-4 flex gap-2 text-[0.78rem] text-faint">
          <ShieldCheck size={16} className="shrink-0" aria-hidden="true" />
          {copy.secureNote}
        </p>
        {PRICES_ARE_PLACEHOLDER && <p className="mt-2 text-[0.78rem] text-faint">{copy.placeholderNote}</p>}
      </aside>
    </form>
  );
}

/** Monthly first when the plan is paid in 12x (docs/specs/preco-parcelado.md). */
function ProductPrice({ cents, monthly }: { cents: number; monthly: boolean }) {
  if (!monthly) return <span className="font-semibold tabular-nums">{formatBRLExact(cents)}</span>;
  return (
    <>
      <span className="block font-semibold tabular-nums">12x {formatBRLExact(Math.floor(cents / CURRENT_PLAN.installments.count))}</span>
      <span className="block text-[0.8rem] text-muted tabular-nums">{formatBRLExact(cents)}</span>
    </>
  );
}

/** A card-like radio: the whole card is the label. */
function Choice({ name, checked, onChange, label, hint, children }: { name: string; checked: boolean; onChange: () => void; label: string; hint: string; children?: React.ReactNode }) {
  return (
    <label className={`flex cursor-pointer items-center justify-between gap-4 rounded-[14px] border bg-surface p-4 ${checked ? "border-navy ring-1 ring-navy" : "border-line hover:border-navy/40"}`}>
      <span className="flex items-start gap-3">
        <input type="radio" name={name} checked={checked} onChange={onChange} className="mt-1 size-4 shrink-0 accent-brand" />
        <span>
          <span className="block font-semibold">{label}</span>
          <span className="mt-0.5 block text-[0.86rem] text-muted">{hint}</span>
        </span>
      </span>
      {children && <span className="shrink-0 text-right">{children}</span>}
    </label>
  );
}

function Input({ name, error, ...rest }: { name: keyof typeof copy.fields; error?: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  const f = copy.fields[name];
  return (
    <div className="mb-4">
      <label htmlFor={`co-${name}`} className="mb-1.5 block text-[0.82rem] text-muted">{f.label}</label>
      <input
        id={`co-${name}`}
        name={name}
        placeholder={f.placeholder}
        className="field-input"
        aria-invalid={!!error}
        aria-describedby={error ? `co-${name}-error` : undefined}
        {...rest}
      />
      {error && <p id={`co-${name}-error`} className="mt-1 text-[0.8rem] text-brand">{error}</p>}
    </div>
  );
}
