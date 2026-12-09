import type { SupabaseClient } from "@supabase/supabase-js";

import { GroupJoin, GroupLinkClosed } from "@/components/join/GroupJoin";
import { companyLogoUrl } from "@/lib/company-logo";
import { createServiceClient } from "@/lib/supabase/service";

export const dynamic = "force-dynamic";

type LinkCompany = { id: string; name: string; logo_path: string | null; settings: { overlay_theme?: { color?: unknown } } | null };

function clean(code: string): string {
  return code.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 16);
}

async function companyFor(code: string): Promise<LinkCompany | null> {
  if (!code) return null;
  /* creator_link_code is newer than the generated types (app migration 252). */
  const db = createServiceClient() as unknown as SupabaseClient;
  const { data } = await db
    .from("companies")
    .select("id, name, logo_path, settings")
    .eq("creator_link_code", code)
    .maybeSingle();
  return (data as LinkCompany | null) ?? null;
}

export async function generateMetadata({ params }: { params: Promise<{ code: string }> }) {
  const company = await companyFor(clean((await params).code));
  return { title: company ? `Join ${company.name}` : "Noni" };
}

/* A company's group link (usenoni.app/j/<code>), dropped in a group chat by
   a manager. The person types their name and email, which makes a creator
   invite (no applying), then gets the TestFlight steps; Open Noni carries the
   invite into the app (noni://join/<token>). ?t=<token> comes back to the
   steps: a return visit, or the code scanned from a laptop. */
export default async function GroupLinkPage({
  params,
  searchParams,
}: {
  params: Promise<{ code: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const code = clean((await params).code);
  const sp = await searchParams;
  const company = await companyFor(code);
  if (!company) return <GroupLinkClosed />;

  const color = company.settings?.overlay_theme?.color;
  const brand = {
    name: company.name,
    logo: companyLogoUrl(company.logo_path),
    color: typeof color === "string" && /^#[0-9a-f]{6}$/i.test(color) ? color : "#1BA6EE",
  };

  let invite: { token: string; email: string } | null = null;
  const t = typeof sp.t === "string" ? sp.t.replace(/[^a-f0-9]/gi, "").slice(0, 64) : "";
  if (t) {
    const db = createServiceClient() as unknown as SupabaseClient;
    const { data } = await db
      .from("company_invites")
      .select("token, email")
      .eq("token", t)
      .eq("company_id", company.id)
      .eq("via_link", true)
      .maybeSingle();
    invite = (data as { token: string; email: string } | null) ?? null;
  }

  return <GroupJoin code={code} brand={brand} invite={invite} />;
}
