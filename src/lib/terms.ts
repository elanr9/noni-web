import { headers } from "next/headers";

import { createClient } from "@/lib/supabase/server";

/* The Terms of Service in force (content/terms.md, its effective date).
   Change both together: a new version is accepted again. */
export const TERMS_VERSION = "2026-11-29";

/** Records that the signed-in person accepted the Terms, for a company when
    one is given (admins only), with the browser's address and device.
    Returns an error line, or null once it is on record. */
export async function recordTermsAcceptance(audience: "creator" | "company", companyId: string | null = null): Promise<string | null> {
  const supabase = await createClient();
  const h = await headers();
  const ip = (h.get("x-forwarded-for") ?? "").split(",")[0].trim() || h.get("x-real-ip") || "";
  const agent = h.get("user-agent") ?? "";
  let call = supabase.rpc("accept_terms" as never, { p_audience: audience, p_version: TERMS_VERSION, p_company_id: companyId } as never);
  if (ip) call = call.setHeader("x-signer-ip", ip);
  if (agent) call = call.setHeader("x-signer-agent", agent.slice(0, 400));
  const { error } = await call;
  return error ? "Could not save. Try again." : null;
}
