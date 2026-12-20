import Link from "next/link";
import { Check, Rocket } from "lucide-react";
import { CURRENT_PLAN, installmentCents, OPENING, totalPriceCents } from "@exactra/shared";
import { planSection as copy } from "@/config/site";
import { formatBRL, formatBRLExact } from "@/lib/format";

/** The single plan (docs/plano.md, decisions 20 and 22): navy summary on the left, what is included on the right. */
export function PlanCard() {
  const plan = CURRENT_PLAN;
  return (
    <section id="plano" className="pb-16 pt-16 md:pb-24 lg:pt-[150px]">
      <div className="container-x">
        <div className="mx-auto mb-12 max-w-[640px] text-center">
          <span className="kicker">{copy.kicker}</span>
          <h2 className="section-title">{copy.title}</h2>
          <p className="mx-auto mt-3.5 max-w-[58ch] text-[1.08rem] text-muted">{copy.sub}</p>
        </div>

        <div className="mx-auto grid max-w-[1000px] overflow-hidden rounded-[26px] border-[1.5px] border-line md:grid-cols-[minmax(0,.9fr)_minmax(0,1.3fr)]">
          <div className="flex flex-col bg-navy px-[22px] py-7 text-white md:p-10">
            <span className="self-start rounded-full bg-brand px-3 py-[5px] text-[0.8rem] font-bold">{copy.tag}</span>
            <h3 className="mt-[18px] font-serif text-[2.2rem] font-semibold">{plan.name}</h3>
            <p className="mt-2 text-on-navy">{plan.tagline}.</p>
            <p className="mt-7 flex items-baseline gap-2 whitespace-nowrap">
              <span className="text-[1.15rem] font-medium text-on-navy">{copy.installmentsPrefix(plan.installments.count)}</span>
              <span className="font-serif text-[3.2rem] leading-none font-semibold tabular-nums sm:text-[3.6rem]">{formatBRLExact(installmentCents(plan.id))}</span>
            </p>
            <p className="mt-1.5 text-[0.95rem] font-medium text-on-navy-faint">{copy.perInstallment}</p>
            <p className="mt-3 text-[0.92rem] text-on-navy">{copy.upfront(formatBRL(totalPriceCents(plan.id)))}</p>
            <Link href={`/checkout?plan=${plan.id}`} className="btn btn-primary mt-7 w-full">{copy.cta}</Link>
            <a href={copy.simulate.href} className="mt-3.5 text-center text-[0.93rem] font-semibold underline underline-offset-4">
              {copy.simulate.label}
            </a>
          </div>
          <div className="px-[22px] py-7 md:p-10">
            <h4 className="mb-[18px] text-[1.05rem] font-bold">{copy.includedTitle}</h4>
            <ul className="grid gap-x-6 gap-y-3.5 sm:grid-cols-2">
              {plan.features.map((f) => (
                <li key={f} className="flex gap-2.5">
                  <Check size={18} className="mt-[3px] shrink-0 text-ok" aria-hidden="true" />
                  {f}
                </li>
              ))}
            </ul>
          </div>
        </div>

        <ul className="mt-7 flex flex-wrap justify-center gap-x-7 gap-y-2 text-[0.93rem] text-muted">
          {copy.payment.map((p) => <li key={p}>{p}</li>)}
        </ul>

        <div className="mx-auto mt-8 flex max-w-[1000px] flex-col gap-4 rounded-[20px] border-[1.5px] border-line bg-surface p-6 sm:flex-row sm:items-center sm:justify-between md:px-10">
          <div className="flex gap-3.5">
            <Rocket size={22} className="mt-0.5 shrink-0 text-brand" aria-hidden="true" />
            <div>
              <h3 className="text-[1.05rem] font-bold">{copy.opening.title}</h3>
              <p className="mt-1 max-w-[62ch] text-[0.93rem] text-muted">{copy.opening.text(formatBRLExact(OPENING.priceCents))}</p>
            </div>
          </div>
          <Link href={copy.opening.href} className="btn btn-ghost shrink-0">{copy.opening.cta}</Link>
        </div>
      </div>
    </section>
  );
}
