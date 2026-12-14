"use client";

import { ChevronRight, LayoutGrid, Plus } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { CompanyMark } from "@/components/CompanySwitcher";
import { Chip, ListCard, ListEmpty, ListPage, PageHead, Pill } from "@/components/kit";
import { statusTone } from "@/lib/ops/mock-data";
import type { PreviewCompanies } from "@/lib/ops/preview";
import type { Company } from "@/lib/ops/types";
import { NewCompanyModal } from "./NewCompanyModal";

function CompanyRow({
  c,
  last,
  applicants,
}: {
  c: Company;
  last: boolean;
  /** Set for a preview campaign: who applied. */
  applicants?: string[];
}) {
  return (
    <Link
      href={`/ops/companies/${c.id}`}
      className={`flex items-center gap-3.5 px-5 py-3 transition-colors duration-[160ms] ease-om hover:bg-fill-quiet ${
        last ? "" : "border-b border-line"
      }`}
    >
      <CompanyMark name={c.name} logoPath={c.logoPath ?? null} size={34} />
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] font-bold text-ink">{c.name}</span>
        <span className="mt-0.5 block truncate text-[13px] font-semibold text-slate-400">
          {applicants ? (applicants.length > 0 ? applicants.join(", ") : "No applicants") : c.admin.email}
        </span>
      </span>
      <span className="w-[210px] text-right text-[13px] font-semibold text-slate-400">
        {applicants ? (
          <>{applicants.length} applied</>
        ) : c.status === "Active" ? (
          <>
            {c.campaigns} campaigns · {c.posts} posts ·{" "}
            <span className="whitespace-nowrap">{c.views} views</span>
          </>
        ) : null}
      </span>
      {applicants ? <Chip tone="slate">Preview</Chip> : <Chip tone={statusTone(c.status)}>{c.status}</Chip>}
      <ChevronRight size={16} className="shrink-0 text-slate-400" />
    </Link>
  );
}

export function CompaniesView({
  companies,
  preview = {},
}: {
  companies: Company[];
  preview?: PreviewCompanies;
}) {
  const [modal, setModal] = useState(false);
  /* Active first, then companies whose admin has not accepted yet, then the preview campaigns. */
  const real = companies.filter((c) => !preview[c.id]);
  const shown = [
    ...real.filter((c) => c.status === "Active"),
    ...real.filter((c) => c.status !== "Active"),
    ...companies.filter((c) => preview[c.id]),
  ];
  return (
    <ListPage>
      <PageHead
        title="Companies"
        right={
          <Pill icon={Plus} onClick={() => setModal(true)}>
            New company
          </Pill>
        }
      />
      <ListCard>
        {shown.length === 0 ? <ListEmpty icon={LayoutGrid}>No companies yet</ListEmpty> : null}
        {shown.map((c, i) => (
          <CompanyRow key={c.id} c={c} last={i === shown.length - 1} applicants={preview[c.id]?.applicants} />
        ))}
      </ListCard>
      {modal ? <NewCompanyModal onClose={() => setModal(false)} /> : null}
    </ListPage>
  );
}
