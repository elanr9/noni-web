"use server";

import { revalidatePath } from "next/cache";

import { creatorInviteBlock } from "@/lib/admin/billing";
import { getSessionProfile, canManageCampaigns, isCompanyAdmin } from "@/lib/auth";
import { callEdgeFunction, type InviteResponse } from "@/lib/edge";
import { getManagerContext } from "@/lib/manager/context";
import { signedMediaUrl } from "@/lib/manager/storage";
import { isStaleCompany, STALE_COMPANY_ERROR } from "@/lib/stale-company";
import { createClient } from "@/lib/supabase/server";
import { createServiceClient } from "@/lib/supabase/service";

export type CreatorActionResult =
  | { ok: true }
  | { ok: false; error: string; upgrade?: boolean };

/* Sends a creator invite through the same edge function the admin Team page
   uses (src/app/admin/team/actions.ts sendTeamInvite): the function writes
   the company_invites row with role + company, which pre-binds the email so
   signing in with it lands the invitee as a creator with zero setup. Gated
   on the company's inviteCreators manager access flag. `companyId` is the
   company the roster was rendered for: the invite is refused when the
   account has since switched to another one. */
export async function sendCreatorInvite(input: {
  companyId: string;
  name: string;
  email: string;
}): Promise<CreatorActionResult> {
  const email = input.email.trim();
  const name = input.name.trim();
  if (!name) return { ok: false, error: "Name is required." };
  if (!email) return { ok: false, error: "Email is required." };

  const { profile } = await getSessionProfile();
  if (!canManageCampaigns(profile)) {
    return { ok: false, error: "Campaign managers only." };
  }
  const companyId = profile?.active_company_id;
  if (!companyId) return { ok: false, error: "No company on this account." };
  if (isStaleCompany(companyId, input.companyId)) {
    return { ok: false, error: STALE_COMPANY_ERROR };
  }

  const { access } = await getManagerContext(companyId);
  if (!access.inviteCreators) {
    return { ok: false, error: "Creator invites are off for managers." };
  }

  /* Same paywall and creator cap as the admin Team page. */
  const block = await creatorInviteBlock(
    companyId,
    isCompanyAdmin(profile) ? "admin" : "manager",
  );
  if (block) return { ok: false, error: block.error, upgrade: true };

  const { data, error } = await callEdgeFunction<InviteResponse>(
    "invite-campaign-manager",
    {
      action: "invite",
      company_id: companyId,
      email,
      role: "creator",
    },
  );
  if (error !== null) {
    if (/already a member/i.test(error)) {
      return { ok: false, error: `${email} is already part of this company.` };
    }
    return { ok: false, error };
  }

  /* The invite edge function keys on email only, so the typed name is
     stored here; roster rows read it (same as the admin Team page). */
  await createServiceClient()
    .from("company_invites")
    .update({ invited_name: name })
    .eq("id", data.invite.id);

  revalidatePath("/manager/creators");
  return { ok: true };
}

/* Emails a pending creator invite again, as a reminder: "Don't forget to
   create your account and join {company}!". Same gate as sending one. */
export async function resendCreatorInvite(
  renderedFor: string,
  inviteId: string,
): Promise<CreatorActionResult> {
  const { profile } = await getSessionProfile();
  if (!canManageCampaigns(profile)) {
    return { ok: false, error: "Campaign managers only." };
  }
  const companyId = profile?.active_company_id;
  if (!companyId) return { ok: false, error: "No company on this account." };
  if (isStaleCompany(companyId, renderedFor)) {
    return { ok: false, error: STALE_COMPANY_ERROR };
  }
  const { access } = await getManagerContext(companyId);
  if (!access.inviteCreators) {
    return { ok: false, error: "Creator invites are off for managers." };
  }

  const { data: invite } = await createServiceClient()
    .from("company_invites")
    .select("id, company_id, role, accepted_at")
    .eq("id", inviteId)
    .maybeSingle();
  if (!invite || invite.company_id !== companyId || invite.role !== "creator") {
    return { ok: false, error: "Invite not found." };
  }
  if (invite.accepted_at) {
    return { ok: false, error: "That invite was already accepted." };
  }

  const { error } = await callEdgeFunction<InviteResponse>(
    "invite-campaign-manager",
    { action: "resend", invite_id: inviteId },
  );
  if (error !== null) return { ok: false, error };
  return { ok: true };
}

/* Chat media lives in the private videos bucket. The thread runs client
   side, so bubbles ask the server to sign each path; the session is
   re-checked here before the service client signs anything. */
export async function signChatMedia(path: string): Promise<string | null> {
  if (!path) return null;
  const { profile } = await getSessionProfile();
  if (!canManageCampaigns(profile) || !profile?.active_company_id) return null;
  /* Chat media paths are minted as {companyId}/chat/{creatorId}/... by the
     apps; refuse to sign anything outside this manager's company. */
  if (!path.startsWith(`${profile.active_company_id}/`)) return null;
  return signedMediaUrl("videos", path);
}

/** The public site, where a group link opens. */
const GROUP_LINK_ORIGIN = "https://www.usenoni.app";

export type GroupLinkResult = { ok: true; url: string } | { ok: false; error: string };

/* The company's group link (app migration 252): one link for a group chat,
   everyone who opens it joins as an invited creator. `reset` replaces it, so
   the old link stops working. */
export async function creatorGroupLink(companyId: string, reset = false): Promise<GroupLinkResult> {
  const { profile } = await getSessionProfile();
  if (!canManageCampaigns(profile)) return { ok: false, error: "Campaign managers only." };
  const active = profile?.active_company_id;
  if (!active) return { ok: false, error: "No company on this account." };
  if (isStaleCompany(active, companyId)) return { ok: false, error: STALE_COMPANY_ERROR };

  const supabase = await createClient();
  /* company_creator_link is newer than the generated types. */
  const { data, error } = await (supabase.rpc as unknown as (
    fn: string,
    args: Record<string, unknown>,
  ) => Promise<{ data: unknown; error: { message: string } | null }>)("company_creator_link", {
    p_company_id: active,
    p_reset: reset,
  });
  if (error || typeof data !== "string") return { ok: false, error: "Could not make the link. Try again." };
  return { ok: true, url: `${GROUP_LINK_ORIGIN}/j/${data}` };
}
