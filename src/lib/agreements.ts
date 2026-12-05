import { createClient } from "@/lib/supabase/server";
import { createServiceClient } from "@/lib/supabase/service";

/* An agreement written for one creator, with its signature record once it
   is signed. Signed ones are read from signed_agreements, the copy that is
   never changed or deleted. Row level security decides
   who may read it: the creator who signed, a manager of the company, or the
   platform account. Names are read with the service client after that. */

export interface SignedAgreement {
  id: string;
  title: string;
  body: string;
  version: number | null;
  sha256: string | null;
  signedName: string;
  /** Null while it waits on the creator. */
  signedAt: string | null;
  /** The drawn signature: SVG path data in a 320 by 120 box. */
  signature: string | null;
  signedIp: string | null;
  signedAgent: string | null;
  companyName: string;
  status: string;
  acceptedAt: string | null;
  acceptedBy: string | null;
  /** Set once the creator left, was removed, or signed a newer agreement. */
  endedAt?: string | null;
  /** The day this agreement's pay starts, when that is not the day it was signed (migration 226). */
  payFrom?: string | null;
}

type ArchiveRow = {
  id: string;
  company_name: string;
  contract_title: string;
  contract_body: string;
  contract_version: number | null;
  contract_sha256: string;
  signed_name: string;
  signed_at: string;
  signature_svg: string | null;
  signed_ip: string | null;
  signed_user_agent: string | null;
  company_signed_name: string | null;
  company_signed_at: string | null;
  ended_at: string | null;
  pay_from: string | null;
};

const ARCHIVE_COLUMNS =
  "id, company_name, contract_title, contract_body, contract_version, contract_sha256, signed_name, signed_at, signature_svg, signed_ip, signed_user_agent, company_signed_name, company_signed_at, ended_at, pay_from";

function fromArchive(r: ArchiveRow): SignedAgreement {
  return {
    id: r.id,
    title: r.contract_title.trim() || "Creator agreement",
    body: r.contract_body.trim(),
    version: r.contract_version,
    sha256: r.contract_sha256,
    signedName: r.signed_name,
    signedAt: r.signed_at,
    signature: r.signature_svg,
    signedIp: r.signed_ip,
    signedAgent: r.signed_user_agent,
    companyName: r.company_name,
    status: r.ended_at ? "ended" : "accepted",
    acceptedAt: r.company_signed_at,
    acceptedBy: r.company_signed_name,
    endedAt: r.ended_at,
    payFrom: r.pay_from,
  };
}

export async function getSignedAgreement(id: string): Promise<SignedAgreement | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const supabase = await createClient();
  /* The permanent copy (migration 187) first: by its own id, or the newest one
     made from this application. It is there after the creator leaves, signs a
     newer agreement or deletes their account. */
  const { data: kept } = await supabase
    .from("signed_agreements" as never)
    .select(ARCHIVE_COLUMNS)
    .eq("id", id)
    .maybeSingle();
  if (kept) return fromArchive(kept as unknown as ArchiveRow);

  const { data } = await supabase
    .from("marketplace_applications" as never)
    .select(
      "id, company_id, status, contract_title, contract_body, contract_version, contract_sha256, signed_name, signed_at, signature_svg, signed_ip, signed_user_agent, decided_by, decided_at, creator_id",
    )
    .eq("id", id)
    .maybeSingle();
  const r = data as {
    id: string;
    company_id: string;
    status: string;
    contract_title: string | null;
    contract_body: string | null;
    contract_version: number | null;
    contract_sha256: string | null;
    signed_name: string | null;
    signed_at: string | null;
    signature_svg: string | null;
    creator_id: string;
    signed_ip: string | null;
    signed_user_agent: string | null;
    decided_by: string | null;
    decided_at: string | null;
  } | null;
  if (!r || !r.contract_body) return null;

  if (r.signed_at) {
    const { data: copy } = await supabase
      .from("signed_agreements" as never)
      .select(ARCHIVE_COLUMNS)
      .eq("application_id", r.id)
      .order("signed_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (copy) return fromArchive(copy as unknown as ArchiveRow);
  }

  const service = createServiceClient();
  const accepted = r.status === "accepted" || r.status === "offered";
  const [{ data: company }, { data: creator }, { data: decider }] = await Promise.all([
    service.from("companies").select("name").eq("id", r.company_id).maybeSingle(),
    service.from("profiles").select("full_name").eq("id", r.creator_id).maybeSingle(),
    accepted && r.decided_by
      ? service.from("profiles").select("full_name").eq("id", r.decided_by).maybeSingle()
      : Promise.resolve({ data: null }),
  ]);

  return {
    id: r.id,
    title: r.contract_title?.trim() || "Creator agreement",
    body: r.contract_body.trim(),
    version: r.contract_version,
    sha256: r.contract_sha256,
    signedName: r.signed_name ?? (creator?.full_name as string | undefined) ?? "Creator",
    signedAt: r.signed_at,
    signature: r.signed_at ? r.signature_svg : null,
    signedIp: r.signed_ip,
    signedAgent: r.signed_user_agent,
    companyName: (company?.name as string | undefined) ?? "Company",
    status: r.status,
    acceptedAt: accepted ? r.decided_at : null,
    acceptedBy: accepted ? ((decider?.full_name as string | undefined) ?? null) : null,
  };
}
