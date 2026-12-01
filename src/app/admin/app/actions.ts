"use server";

import { revalidatePath } from "next/cache";

import { getSessionProfile, isCompanyAdmin, isPlatformAdmin } from "@/lib/auth";
import { isStaleCompany, STALE_COMPANY_ERROR } from "@/lib/stale-company";
import type { Json } from "@/lib/supabase/database.types";
import { createServiceClient } from "@/lib/supabase/service";

/* The admin says they have the app. The setup step also finishes by itself
   once an admin signs in on the app with notifications on; this is for the
   ones who left notifications off, so the step never holds them. */
export async function markAppReady(renderedFor: string): Promise<{ ok: true } | { ok: false; error: string }> {
  if (process.env.NODE_ENV === "development" && process.env.ADMIN_QA_MOCK === "1") return { ok: true };

  const { profile } = await getSessionProfile();
  if (!isCompanyAdmin(profile) && !isPlatformAdmin(profile)) {
    return { ok: false, error: "Company admins only." };
  }
  const companyId = profile?.active_company_id;
  if (!companyId) return { ok: false, error: "No company on this account." };
  if (isStaleCompany(companyId, renderedFor)) return { ok: false, error: STALE_COMPANY_ERROR };

  const supabase = createServiceClient();
  const { data, error: readError } = await supabase.from("companies").select("settings").eq("id", companyId).maybeSingle();
  if (readError) return { ok: false, error: readError.message };
  const settings =
    data?.settings && typeof data.settings === "object" && !Array.isArray(data.settings)
      ? (data.settings as Record<string, Json | undefined>)
      : {};
  const { error } = await supabase
    .from("companies")
    .update({ settings: { ...settings, app_ready: true } })
    .eq("id", companyId);
  if (error) return { ok: false, error: error.message };

  revalidatePath("/admin", "layout");
  return { ok: true };
}
