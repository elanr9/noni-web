"use server";

import { revalidatePath } from "next/cache";
import { getSessionProfile, isPlatformAdmin } from "@/lib/auth";
import {
  callEdgeFunction,
  type CreateCompanyResponse,
  type InviteResponse,
} from "@/lib/edge";
import { readSiteForCompany } from "@/lib/ops/read-site";
import { createServiceClient } from "@/lib/supabase/service";
import { setCompanyPlan, type OpsPlan } from "@/app/ops/companies/[id]/actions";

export type OpsActionResult = { ok: true } | { ok: false; error: string };

export type CreateCompanyResult =
  | {
      ok: true;
      companyId: string;
      /** Companies the admin email already belongs to. Their new admin
          membership is added alongside; nothing existing is replaced. */
      existingCompanies: number;
    }
  | { ok: false; error: string };

async function requirePlatformAdmin(): Promise<string | null> {
  const { userId, profile } = await getSessionProfile();
  if (!userId || !isPlatformAdmin(profile)) {
    return "Platform ops only.";
  }
  return null;
}

/* Creates the company, then emails its one admin an invite. The company
   stays invite-pending (visible only on the Invites page) until the admin
   accepts, so no redirect to a detail page here. */
export async function createCompany(input: {
  name: string;
  website: string | null;
  adminName: string;
  adminEmail: string;
  /** Sold on a sales call: who runs it ("noni" Done for you, "me" they run
      it on Noni), or null to let them pick in the onboarding chat. */
  runBy?: "noni" | "me" | null;
  /** A plan already agreed (set by hand, invoiced), or "none" to leave it. */
  plan?: OpsPlan;
}): Promise<CreateCompanyResult> {
  const denied = await requirePlatformAdmin();
  if (denied) return { ok: false, error: denied };

  const name = input.name.trim();
  if (!name) return { ok: false, error: "Company name is required." };
  if (!input.adminName.trim()) {
    return { ok: false, error: "The company admin's name is required." };
  }
  const adminEmail = input.adminEmail.trim();
  if (!adminEmail) return { ok: false, error: "The company admin's email is required." };

  const { data, error } = await callEdgeFunction<CreateCompanyResponse>(
    "ops-create-company",
    {
      action: "create",
      name,
      ...(input.website?.trim() ? { website: input.website.trim() } : {}),
    },
  );
  if (error !== null) return { ok: false, error };

  const { data: inviteData, error: inviteError } = await callEdgeFunction<InviteResponse>(
    "invite-campaign-manager",
    {
      action: "invite",
      company_id: data.company.id,
      email: adminEmail,
      role: "company_admin",
    },
  );
  if (inviteError !== null) {
    return {
      ok: false,
      error: `Company created, but the admin invite failed: ${inviteError}`,
    };
  }

  /* Its website is read now, while the invite is on its way. */
  await readSiteForCompany(data.company.id, input.website);

  const service = createServiceClient();

  /* A company Noni invites arrives set up: its admin opens the invite and
     lands on the dashboard's onboarding steps. There is no second chat. */
  const dfy = input.runBy === "noni";
  await service
    .from("companies")
    .update({
      intake: { ...(input.runBy ? { campaigns_run_by: input.runBy } : {}), source: "invite" },
      onboarded_at: new Date().toISOString(),
      ...(input.runBy ? { manager_count: dfy ? 0 : 1, self_is_manager: !dfy } : {}),
    })
    .eq("id", data.company.id);
  if (input.plan && input.plan !== "none") {
    const planned = await setCompanyPlan({ companyId: data.company.id, plan: input.plan });
    if (!planned.ok) return { ok: false, error: `Company created, but the plan was not set: ${planned.error}` };
  }

  /* The invite edge function keys on email only, so the admin's name is
     stored here; onboarding prefills the greeting from it. */
  await service
    .from("company_invites")
    .update({ invited_name: input.adminName.trim() })
    .eq("id", inviteData.invite.id);

  /* Accepted invites for this email elsewhere mean the person already has
     memberships; accepting this one adds to them (apply_invite_membership). */
  const { count } = await service
    .from("company_invites")
    .select("id", { count: "exact", head: true })
    .ilike("email", adminEmail)
    .neq("company_id", data.company.id)
    .not("accepted_at", "is", null);

  revalidatePath("/ops");
  revalidatePath("/ops/companies");
  revalidatePath("/ops/invites");
  return { ok: true, companyId: data.company.id, existingCompanies: count ?? 0 };
}

export async function inviteCampaignManager(input: {
  companyId: string;
  email: string;
  role?: "company_admin" | "campaign_manager";
}): Promise<OpsActionResult> {
  const denied = await requirePlatformAdmin();
  if (denied) return { ok: false, error: denied };

  const email = input.email.trim();
  if (!email) return { ok: false, error: "Email is required." };

  const { error } = await callEdgeFunction<InviteResponse>(
    "invite-campaign-manager",
    {
      action: "invite",
      company_id: input.companyId,
      email,
      role: input.role ?? "campaign_manager",
    },
  );
  if (error) return { ok: false, error };

  revalidatePath(`/ops/companies/${input.companyId}`);
  revalidatePath("/ops/invites");
  revalidatePath("/ops");
  return { ok: true };
}

export async function resendInvite(input: {
  inviteId: string;
}): Promise<OpsActionResult> {
  const denied = await requirePlatformAdmin();
  if (denied) return { ok: false, error: denied };

  const { error } = await callEdgeFunction<InviteResponse>(
    "invite-campaign-manager",
    { action: "resend", invite_id: input.inviteId },
  );
  if (error) return { ok: false, error };

  revalidatePath("/ops/invites");
  return { ok: true };
}

/* Approves or turns down an application from /apply. Approving a company
   creates it with the applicant as its admin; approving a creator opens
   their creator account. The applicant is emailed either way. */
export async function decideApplication(input: {
  id: string;
  decision: "approve" | "reject";
  note?: string;
}): Promise<OpsActionResult> {
  const denied = await requirePlatformAdmin();
  if (denied) return { ok: false, error: denied };
  const result = await callEdgeFunction<unknown>("apply-chat", {
    action: "decide",
    id: input.id,
    decision: input.decision,
    ...(input.note?.trim() ? { note: input.note.trim() } : {}),
  });
  if (result.error !== null) return { ok: false, error: result.error };
  revalidatePath("/ops", "layout");
  return { ok: true };
}
