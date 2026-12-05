import type { CompanyPayData } from "@/app/ops/companies/[id]/pay-actions";
import { PageHead } from "@/components/kit";
import { CompanyPay, type PayView } from "@/components/ops/company/CompanyPay";
import { OpsShell } from "@/components/ops/OpsShell";
import type { TermsChange } from "@/lib/pay-changes";

/* Dev preview of the Creator pay tab on /ops/companies/[id] with sample
   data. 404 in production through the /internal layout. ?v= picks the view
   (pay, posting, signing, history) or a dialog (review, ask). */
const NAMES = ["Maya Chen", "Jordan Alvarez", "Priya Nair", "Tom Becker", "Lena Fischer", "Sam Okafor", "Ava Rossi"];
const change = (i: number, via: "company" | "noni"): TermsChange => ({
  id: `ch-${i}`,
  lines: [
    { key: "video", label: "A video", from: `$${10 + i}`, to: `$${12 + i}`, worse: false },
    { key: "min_views", label: "Views to get paid", from: "500", to: "1,000", worse: true },
  ],
  worse: true,
  via,
  starts_on: `2026-12-${String(12 - i).padStart(2, "0")}`,
  sign_by: `2026-12-${String(12 - i).padStart(2, "0")}`,
  created_at: `2026-12-${String(5 - Math.min(i, 4)).padStart(2, "0")}T15:00:00Z`,
});
const DATA: CompanyPayData = {
  listingId: "l1",
  terms: {
    posts_per_day_min: 2,
    posts_per_day_max: 3,
    post_days: [1, 2, 3, 4, 5],
    video_post_cents: 1000,
    static_post_cents: 500,
    cents_per_1k_views: 100,
    view_pay_cap_cents: 30000,
    min_views: 1000,
    extra_terms: null,
  },
  signed: 7,
  request: {
    id: "r1",
    body: "We want to stop paying per post and pay $3 per 1,000 views instead, capped at $500 a post.",
    status: "open",
    reply: null,
    created_at: "2026-12-04T18:00:00Z",
  },
  progress: {
    change: change(0, "noni"),
    creators: NAMES.map((name, i) => ({
      update_id: `u-${i}`,
      creator_id: `c-${i}`,
      name,
      status: i < 2 ? "pending" : i === 2 ? "overdue" : "signed",
      signed_at: i > 2 ? "2026-12-06T12:00:00Z" : null,
      sign_by: "2026-12-12",
    })),
  },
  history: [0, 1, 2, 3, 4, 5, 6].map((i) => change(i, i % 2 ? "company" : "noni")),
};

const VIEW: Record<string, PayView> = { pay: "Pay", posting: "Posting", signing: "Signing", history: "History" };
const TABS = ["Analytics", "Team", "Posts", "Company Brain", "Creator pay", "Billing", "Test mode"];

export default async function OpsPayPreview({ searchParams }: { searchParams: Promise<{ v?: string }> }) {
  const { v = "pay" } = await searchParams;
  return (
    <OpsShell name="Riley Chen" searchData={{ companies: [], people: [], invites: [] }}>
      <PageHead title="Inkbound AI" sub="www.inkbound.ai · joined Nov 26 · 1 admin, 1 manager, 7 creators" />
      {/* The company page's own tab row, drawn still so the height matches. */}
      <div className="mb-4 flex gap-1 overflow-hidden">
        {TABS.map((t) => (
          <span key={t} className={`shrink-0 whitespace-nowrap px-2.5 py-[7px] text-[13px] font-bold rounded-pill sm:px-[15px] ${t === "Creator pay" ? "bg-blue-100 text-blue-700" : "text-slate-400"}`}>
            {t}
          </span>
        ))}
      </div>
      <CompanyPay companyId="x" preview={DATA} startView={VIEW[v] ?? "Pay"} startOpen={v === "review" ? "review" : v === "ask" ? "ask" : undefined} />
    </OpsShell>
  );
}
