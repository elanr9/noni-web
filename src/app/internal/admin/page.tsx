import { AdminShell } from "@/components/admin/AdminShell";
import { BillingView } from "@/components/admin/billing/BillingView";
import { PostsView } from "@/components/admin/posts/PostsView";
import { MemberProfile } from "@/components/admin/team/MemberProfile";
import { TeamView } from "@/components/admin/team/TeamView";
import { SetupChecklist } from "@/components/admin/todo/SetupChecklist";
import { PageHead } from "@/components/kit";
import { MOCK_DATASET } from "@/lib/admin/mock-data";
import { deriveSetupStatus } from "@/lib/admin/setup";
import type { AdminBilling } from "@/lib/admin/types";

/* Dev preview of the company admin pages on the mock dataset, inside the
   real shell with a company in the top bar. 404 in production through the
   /internal layout. ?page=home|team|member|posts|settings, ?plan=none shows
   Settings before a plan, ?dual=1 adds the campaign manager version,
   ?at=logo|app|... shows Onboarding at that step. ?invoice=fee|free puts
   an unpaid budget invoice on Settings, with the processing fee or a first
   deposit without one. */
export default async function AdminPreviewPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const sp = await searchParams;
  const page = typeof sp.page === "string" ? sp.page : "home";
  const data = MOCK_DATASET;
  const setup = deriveSetupStatus(data);
  const member = data.creators[0] ?? data.managers[0];
  /* The mock company has no plan; Settings previews on a paid one. */
  const billing: AdminBilling =
    sp.plan === "none"
      ? data.billing
      : {
          ...data.billing,
          subscription: {
            status: "active",
            tier: "premium",
            cadence: "annual",
            price: 250,
            renewsAt: "Nov 25, 2027",
            cardBrand: "Visa",
            cardLast4: "4242",
          },
          monthlySpendLimit: 1500,
          spentThisMonth: 620,
          creditBalance: 880,
          stripeConnected: true,
          supabaseConnected: true,
          topUpHistory: [{ amt: 1500, date: "Nov 2, 2026", kind: "budget" }],
        };

  return (
    <AdminShell
      companyName={data.company.name}
      name="Riley Chen"
      people={[]}
      setupRemaining={setup.remaining}
      setupComplete={setup.complete}
      dualRole={sp.dual === "1"}
      companies={[
        {
          company_id: data.company.id,
          name: "Inkbound AI",
          logo_path: null,
          role: "company_admin",
          is_active: true,
          waiting: 0,
          line: "Caught up",
        },
      ]}
    >
      {page === "team" ? (
        <TeamView
          start={sp.tab === "managers" ? "Managers" : "Creators"}
          companyId={data.company.id}
          managers={data.managers}
          creators={
            /* ?invited=1 adds pending invites, which carry Resend. */
            sp.invited === "1"
              ? [
                  ...data.creators.slice(0, 2),
                  { id: "invite-preview-1", role: "Creator", name: "Sebastian Delacruz", email: "sebastian.delacruz@example.com", status: "Invite sent", joined: "Just now" },
                  { id: "invite-preview-2", role: "Creator", name: "Danny Guerrero", email: "danny@example.com", status: "Invite sent", joined: "Just now" },
                ]
              : data.creators
          }
          warming={sp.warm === "1" && data.creators[0] ? { [data.creators[0].id]: new Date(Date.now() + 31 * 3600_000).toISOString() } : undefined}
        />
      ) : page === "member" && member ? (
        <MemberProfile
          member={member}
          companyId={data.company.id}
          companyName={data.company.name}
          posts={data.posts.filter((p) => p.creator === member.name)}
          briefs={data.briefs}
          canRemove
        />
      ) : page === "posts" ? (
        <PostsView posts={data.posts} dayActivity={data.dayActivity} />
      ) : page === "settings" ? (
        <BillingView
          companyId={data.company.id}
          billing={billing}
          simulated={false}
          notice={null}
          budgetInvoice={
            sp.invoice === "fee"
              ? { amount: 1812.8, fee: 52.8, feeWaived: false, due: "Dec 16", url: "#" }
              : sp.invoice === "free"
                ? { amount: 1500, fee: 0, feeWaived: true, due: "Dec 16", url: "#" }
                : null
          }
        />
      ) : (
        <div>
          <PageHead title={`Set up ${data.company.name}`} />
          <SetupChecklist
            companyId={data.company.id}
            steps={typeof sp.at === "string" ? setup.steps.map((s, i, all) => ({ ...s, done: i < all.findIndex((x) => x.key === sp.at) })) : setup.steps}
          />
        </div>
      )}
    </AdminShell>
  );
}
