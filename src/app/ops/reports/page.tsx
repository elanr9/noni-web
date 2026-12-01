import Link from "next/link";
import { Chip, ListCard, ListEmpty, ListPage, PageHead } from "@/components/kit";
import { createServiceClient } from "@/lib/supabase/service";
import { resolveReport } from "./actions";

export const dynamic = "force-dynamic";

type Report = {
  id: string;
  kind: string;
  reason: string;
  excerpt: string | null;
  status: "open" | "actioned" | "dismissed";
  created_at: string;
  reporter_id: string | null;
  target_user_id: string | null;
  company_id: string | null;
};

const KIND: Record<string, string> = {
  message: "Message",
  manager_message: "Team message",
  marketplace_message: "Campaign message",
  listing: "Campaign",
  creator: "Creator profile",
};

/* Content people reported in the app (App Store guideline 1.2), open first.
   Each one is answered within 24 hours. The ops layout already limits /ops to
   the platform admin; the action checks again. */
export default async function OpsReportsPage() {
  const db = createServiceClient();
  const { data } = await db
    .from("content_reports")
    .select("id, kind, reason, excerpt, status, created_at, reporter_id, target_user_id, company_id")
    .order("created_at", { ascending: false })
    .limit(300);
  const reports = ((data ?? []) as Report[]).sort(
    (a, b) => Number(b.status === "open") - Number(a.status === "open"),
  );

  const userIds = [...new Set(reports.flatMap((r) => [r.reporter_id, r.target_user_id]).filter((v): v is string => !!v))];
  const companyIds = [...new Set(reports.map((r) => r.company_id).filter((v): v is string => !!v))];
  const [people, companies] = await Promise.all([
    userIds.length ? db.from("profiles").select("id, full_name").in("id", userIds) : Promise.resolve({ data: [] }),
    companyIds.length ? db.from("companies").select("id, name").in("id", companyIds) : Promise.resolve({ data: [] }),
  ]);
  const personName = new Map((people.data ?? []).map((p) => [p.id as string, (p.full_name as string | null) || "No name"]));
  const companyName = new Map((companies.data ?? []).map((c) => [c.id as string, c.name as string]));

  const link = "font-bold text-ink no-underline hover:text-blue-600";

  return (
    <ListPage>
      <PageHead title="Reports" />
      <ListCard>
        {reports.length === 0 ? <ListEmpty>No reports.</ListEmpty> : null}
        {reports.map((r) => (
          <div key={r.id} className="flex items-center gap-3.5 border-b border-line px-5 py-3.5 last:border-b-0">
            <span className="min-w-0 flex-1">
              <span className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                <span className="text-[14.5px] font-bold text-ink">{KIND[r.kind] ?? r.kind}</span>
                <span className="text-[13px] font-semibold text-slate-400">
                  {r.reason} · {new Date(r.created_at).toLocaleDateString("en-US", { month: "short", day: "numeric" })}
                </span>
              </span>
              {r.excerpt ? <span className="mt-1 block text-[14px] font-semibold leading-[1.45] text-ink">{r.excerpt}</span> : null}
              <span className="mt-1 block text-[13px] font-semibold text-slate-400">
                {"About "}
                {r.target_user_id ? (
                  <Link className={link} href={`/ops/users/${r.target_user_id}`}>
                    {personName.get(r.target_user_id) ?? "Deleted account"}
                  </Link>
                ) : (
                  "nobody on record"
                )}
                {r.company_id ? (
                  <>
                    {" at "}
                    <Link className={link} href={`/ops/companies/${r.company_id}`}>
                      {companyName.get(r.company_id) ?? "Deleted company"}
                    </Link>
                  </>
                ) : null}
                {" · reported by "}
                {r.reporter_id ? (
                  <Link className={link} href={`/ops/users/${r.reporter_id}`}>
                    {personName.get(r.reporter_id) ?? "Deleted account"}
                  </Link>
                ) : (
                  "a deleted account"
                )}
              </span>
            </span>
            {r.status === "open" ? (
              <form action={resolveReport} className="flex shrink-0 gap-2">
                <input type="hidden" name="id" value={r.id} />
                <button
                  name="status"
                  value="actioned"
                  className="cursor-pointer rounded-full border-none bg-blue-600 px-4 py-2 text-[13px] font-bold text-white"
                >
                  Remove
                </button>
                <button
                  name="status"
                  value="dismissed"
                  className="cursor-pointer rounded-full border border-line bg-white px-4 py-2 text-[13px] font-bold text-ink"
                >
                  Dismiss
                </button>
              </form>
            ) : (
              <Chip tone="slate">{r.status === "actioned" ? "Removed" : "Dismissed"}</Chip>
            )}
          </div>
        ))}
      </ListCard>
    </ListPage>
  );
}
