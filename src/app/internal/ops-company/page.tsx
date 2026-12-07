import type { CompanyInvoice } from "@/app/ops/companies/[id]/actions";
import { Chip, PageHead } from "@/components/kit";
import { CompanyAnalytics } from "@/components/ops/company/CompanyAnalytics";
import { CompanyBilling } from "@/components/ops/company/CompanyBilling";
import { RemoveCompany } from "@/components/ops/company/RemoveCompany";
import { OpsShell } from "@/components/ops/OpsShell";
import { COMPANY_BILLING, COMPANY_DAYS, SEED_COMPANIES, SEED_PEOPLE, SEED_POSTS } from "@/lib/ops/mock-data";

/* Dev preview of the Analytics and Billing tabs on /ops/companies/[id] with
   sample data. 404 in production through the /internal layout. ?v= picks
   the tab (analytics, billing); ?empty=1 shows a company with nothing yet. */
const INVOICES: CompanyInvoice[] = [
  { id: "in_1", what: "Creator budget", amount: 1000, status: "open", date: "Dec 7", url: "#" },
  { id: "in_2", what: "Plan", amount: 499, status: "paid", date: "Dec 1", url: "#" },
  { id: "in_3", what: "Creator budget", amount: 2500, status: "paid", date: "Nov 7", url: "#" },
  { id: "in_4", what: "Creator budget", amount: 2500, status: "void", date: "Oct 7", url: "#" },
  { id: "in_5", what: "Creator budget", amount: 2500, status: "paid", date: "Sep 7", url: "#" },
];
const TABS = ["Analytics", "Team", "Posts", "Company Brain", "Creator pay", "Billing", "Test mode"];

export default async function OpsCompanyPreview({
  searchParams,
}: {
  searchParams: Promise<{ v?: string; empty?: string }>;
}) {
  const { v = "analytics", empty } = await searchParams;
  const seed = SEED_COMPANIES[0];
  const company = empty
    ? { ...seed, id: "new", name: "Inkbound AI", website: "www.inkbound.ai", posts: 0, campaigns: 0, creators: 0, views: "0", deltas: {}, series: Array<number>(12).fill(0) }
    : seed;
  const active = v === "billing" ? "Billing" : "Analytics";
  return (
    <OpsShell name="Riley Chen" searchData={{ companies: [], people: [], invites: [] }}>
      <PageHead
        title={company.name}
        sub={`${company.website} · joined ${company.joined}`}
        right={
          <>
            <Chip tone="green">{company.status}</Chip>
            <RemoveCompany company={company} />
          </>
        }
      />
      {/* The company page's own tab row, drawn still so the height matches. */}
      <div className="mb-4 flex gap-1 overflow-hidden">
        {TABS.map((t) => (
          <span key={t} className={`shrink-0 whitespace-nowrap px-2.5 py-[7px] text-[13px] font-bold rounded-pill sm:px-[15px] ${t === active ? "bg-blue-100 text-blue-700" : "text-slate-400"}`}>
            {t}
          </span>
        ))}
      </div>
      {active === "Billing" ? (
        <CompanyBilling
          company={company}
          billing={empty ? { monthly: 0, spent: 0, topups: [], pingTo: "", plan: null, status: "none", balance: 0 } : { ...COMPANY_BILLING.c1, plan: "premium_annual", status: "active", balance: 360 }}
          preview={empty ? [] : INVOICES}
        />
      ) : (
        <CompanyAnalytics company={company} people={SEED_PEOPLE} posts={SEED_POSTS} days={empty ? {} : COMPANY_DAYS} />
      )}
    </OpsShell>
  );
}
