"use client";

import { feedbackCopy } from "@/config/feedback";
import { Loading } from "@/components/common/Loading";
import Link from "next/link";
import { OPENING } from "@exactra/shared";
import { adminCopy } from "@/config/admin";
import { api } from "@/lib/api";
import { formatDate } from "@/lib/format";
import { useLoad } from "./useLoad";

const copy = adminCopy.openings;

/** Company openings bought on the site (docs/specs/abertura-online.md). */
export function OpeningsTable() {
  const { data, error, loading } = useLoad(() => api.adminOpenings(), []);
  return (
    <>
      {data && loading && <Loading compact label={feedbackCopy.updating} />}
      <h1 className="mb-1.5 text-[1.3rem] font-semibold">{copy.title}</h1>
      <p className="mb-4 max-w-[70ch] text-[0.88rem] text-muted">{copy.lede}</p>
      {error && <p className="text-brand">{adminCopy.loadError}</p>}
      {!data && !error && <Loading />}
      {data?.length === 0 && <p className="rounded-[14px] border border-line bg-surface p-6 text-muted">{copy.empty}</p>}
      {!!data?.length && (
        <div className="overflow-x-auto rounded-[14px] border border-line bg-surface">
          <table className="w-full min-w-[760px] text-left text-[0.88rem]">
            <thead className="border-b border-line text-[0.78rem] text-faint">
              <tr>{Object.values(copy.cols).map((h) => <th key={h} className="px-4 py-3 font-medium">{h}</th>)}</tr>
            </thead>
            <tbody>
              {data.map((o) => (
                <tr key={o.id} className="border-b border-line last:border-0">
                  <td className="px-4 py-3">
                    <div className="font-medium">{o.name}</div>
                    <div className="text-[0.78rem] text-faint">{o.email}</div>
                  </td>
                  <td className="px-4 py-3">
                    <a href={`https://wa.me/55${o.phone}`} target="_blank" rel="noopener" className="font-mono tabular-nums hover:text-brand">{o.phone}</a>
                  </td>
                  <td className="px-4 py-3">{OPENING.names[o.kind]}</td>
                  <td className="px-4 py-3">
                    {o.contractId ? <Link href={`/admin/contrato?id=${o.contractId}`} className="underline">{copy.contract}</Link> : copy.no}
                  </td>
                  <td className={`px-4 py-3 ${o.status === "PAID" ? "font-semibold text-ok" : ""}`}>{copy.status[o.status]}</td>
                  <td className="px-4 py-3 font-mono tabular-nums">{formatDate(o.paidAt ?? o.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
