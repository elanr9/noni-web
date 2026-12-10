"use server";

import { canManageCampaigns, getSessionProfile, isPlatformAdmin } from "@/lib/auth";
import { callEdgeFunction } from "@/lib/edge";
import { ACTIVE_RUN, loadScout, type ScoutData, type ScoutSender, type ScoutStatus } from "@/lib/scout";
import { createServiceClient } from "@/lib/supabase/service";

/* Scout tab actions, shared by /admin/scout (the company's own) and
   /ops/scout/[id] (the platform admin, for any company). */

type Gate = { ok: true; companyId: string } | { ok: false; error: string };

async function gate(companyId?: string): Promise<Gate> {
  const { profile } = await getSessionProfile();
  if (companyId && isPlatformAdmin(profile)) return { ok: true, companyId };
  const active = profile?.active_company_id;
  if (!active || !(canManageCampaigns(profile) || isPlatformAdmin(profile))) {
    return { ok: false, error: "You cannot use Scout here." };
  }
  if (companyId && companyId !== active) return { ok: false, error: "Wrong company." };
  return { ok: true, companyId: active };
}

export async function startScout(input: {
  companyId?: string;
  brief: string;
  platforms: ("tiktok" | "instagram")[];
  seeds: string[];
  minFollowers: number | null;
  maxFollowers: number | null;
  /** Who the search must reach, from the board's filters: in words and as values. */
  want?: string;
  filters?: { gender: string[]; age: string[]; kind: string[]; on_camera: boolean };
  /** Find more inside this saved search; without it a new saved search starts. */
  searchId?: string;
}): Promise<{ ok: true; data: ScoutData } | { ok: false; error: string }> {
  const g = await gate(input.companyId);
  if (!g.ok) return g;
  /* A company starts only its first search itself; after that it asks
     (requestScout) and Noni runs the search from ops. */
  const db = createServiceClient();
  const { profile } = await getSessionProfile();
  const asOps = Boolean(input.companyId) && isPlatformAdmin(profile);
  if (!asOps) {
    const { count } = await db
      .from("scout_runs")
      .select("id", { count: "exact", head: true })
      .eq("company_id", g.companyId)
      .neq("status", "failed");
    if ((count ?? 0) > 0) return { ok: false, error: "Request a new search." };
  }
  const r = await callEdgeFunction<{ run: unknown }>("scout", {
    action: "start",
    company_id: g.companyId,
    brief: input.brief,
    platforms: input.platforms,
    seeds: input.seeds,
    min_followers: input.minFollowers,
    max_followers: input.maxFollowers,
    want: input.want || undefined,
    filters: input.filters,
    search_id: input.searchId,
  });
  if (r.error !== null) return { ok: false, error: r.error };
  /* The search the company asked for is now running. */
  if (asOps && !input.searchId) {
    await db.from("scout_requests").update({ handled_at: new Date().toISOString() }).eq("company_id", g.companyId).is("handled_at", null);
  }
  const data = await loadScout(g.companyId);
  return data ? { ok: true, data } : { ok: false, error: "Company not found." };
}

/* A company asks for a new search: one open request at a time, emailed to
   the founders, run by Noni from /ops/scout. */
export async function requestScout(input: { brief: string }): Promise<{ ok: true; data: ScoutData } | { ok: false; error: string }> {
  const g = await gate();
  if (!g.ok) return g;
  const brief = input.brief.trim().slice(0, 600);
  if (brief.length < 3) return { ok: false, error: "Say who to look for." };
  const { userId } = await getSessionProfile();
  const db = createServiceClient();
  const { error } = await db.from("scout_requests").insert({ company_id: g.companyId, requested_by: userId, brief });
  /* 23505: a request is already open, which is all the company needs. */
  if (error && error.code !== "23505") return { ok: false, error: "Could not send. Try again in a moment." };
  const data = await loadScout(g.companyId);
  return data ? { ok: true, data } : { ok: false, error: "Company not found." };
}

/* Polled while a run is going. Nudges the run along when no worker holds
   it, so it moves as fast as Apify and Claude allow instead of once a
   minute on the cron. */
export async function refreshScout(companyId?: string): Promise<{ ok: true; data: ScoutData } | { ok: false; error: string }> {
  const g = await gate(companyId);
  if (!g.ok) return g;
  const data = await loadScout(g.companyId);
  if (!data) return { ok: false, error: "Company not found." };
  const run = data.run;
  if (run && ACTIVE_RUN.includes(run.status) && (!run.lease_until || Date.parse(run.lease_until) < Date.now())) {
    await callEdgeFunction("scout", { action: "tick", run_id: run.id });
  }
  return { ok: true, data };
}

/* The first message is written when the company opens someone, not for
   every match a search finds. */
export async function writeScoutMessage(input: {
  companyId?: string;
  id: string;
}): Promise<{ ok: true; dm: string | null; email_subject: string | null; email_body: string | null } | { ok: false; error: string }> {
  const g = await gate(input.companyId);
  if (!g.ok) return g;
  const { data: row } = await createServiceClient()
    .from("scout_creators")
    .select("id")
    .eq("id", input.id)
    .eq("company_id", g.companyId)
    .maybeSingle();
  if (!row) return { ok: false, error: "Creator not found." };
  const r = await callEdgeFunction<{ dm: string | null; email_subject: string | null; email_body: string | null }>("scout", {
    action: "write",
    creator_id: input.id,
  });
  if (r.error !== null) return { ok: false, error: r.error };
  return { ok: true, dm: r.data.dm, email_subject: r.data.email_subject, email_body: r.data.email_body };
}

const NEXT: Partial<Record<ScoutStatus, ScoutStatus[]>> = {
  match: ["contacted", "skipped"],
  skipped: ["match"],
  contacted: ["replied", "passed", "match"],
  replied: ["passed", "contacted"],
  passed: ["match"],
  applied: ["passed"],
};

export async function updateScoutCreator(input: {
  companyId?: string;
  id: string;
  status?: ScoutStatus;
  dm?: string;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const g = await gate(input.companyId);
  if (!g.ok) return g;
  const db = createServiceClient();
  const { data: row } = await db
    .from("scout_creators")
    .select("id, status, profile_id")
    .eq("id", input.id)
    .eq("company_id", g.companyId)
    .maybeSingle();
  if (!row) return { ok: false, error: "Creator not found." };

  const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (typeof input.dm === "string") patch.dm = input.dm.trim().slice(0, 1200);
  if (input.status && input.status !== row.status) {
    // Accepting someone who applied through the join link.
    if (input.status === "joined") {
      if (row.status !== "applied" || !row.profile_id) return { ok: false, error: "Only people who applied can be accepted." };
      const { error } = await db.rpc("marketplace_join", { p_company_id: g.companyId, p_creator_id: row.profile_id });
      if (error) return { ok: false, error: error.message };
      patch.joined_at = new Date().toISOString();
    } else if (!(NEXT[row.status as ScoutStatus] ?? []).includes(input.status)) {
      return { ok: false, error: "That move is not allowed." };
    }
    patch.status = input.status;
    if (input.status === "contacted" && row.status === "match") patch.contacted_at = new Date().toISOString();
    if (input.status === "replied") patch.replied_at = new Date().toISOString();
  }
  const { error } = await db.from("scout_creators").update(patch).eq("id", row.id);
  return error ? { ok: false, error: error.message } : { ok: true };
}

/* Who the first message is from: the signed in manager's first name, their
   phone and their title. The phone is asked once, the first time they open
   someone, and kept on their profile. */
export async function scoutSender(): Promise<ScoutSender | null> {
  const { userId } = await getSessionProfile();
  if (!userId) return null;
  const { data } = await createServiceClient().from("profiles").select("full_name, phone, onboarding_answers").eq("id", userId).maybeSingle();
  if (!data) return null;
  const answers = (data.onboarding_answers ?? {}) as { scout_title?: unknown };
  return {
    name: ((data.full_name as string | null) ?? "").trim().split(" ")[0] ?? "",
    phone: (data.phone as string | null) ?? "",
    title: typeof answers.scout_title === "string" ? answers.scout_title : "",
  };
}

export async function saveScoutSender(input: { phone: string; title: string }): Promise<{ ok: true; sender: ScoutSender } | { ok: false; error: string }> {
  const g = await gate();
  const { userId, profile } = await getSessionProfile();
  if (!userId || (!g.ok && !isPlatformAdmin(profile))) return { ok: false, error: "You cannot use Scout here." };
  const digits = input.phone.replace(/\D/g, "");
  if (digits.length < 10 || digits.length > 15) return { ok: false, error: "Enter your phone number." };
  const phone = digits.length === 10 ? `+1${digits}` : `+${digits}`;
  const title = input.title.trim().slice(0, 40);
  const db = createServiceClient();
  const { data: row } = await db.from("profiles").select("onboarding_answers").eq("id", userId).maybeSingle();
  const answers = { ...((row?.onboarding_answers ?? {}) as Record<string, unknown>), scout_title: title };
  const { error } = await db.from("profiles").update({ phone, onboarding_answers: answers }).eq("id", userId);
  if (error) return { ok: false, error: "Could not save. Try again." };
  const sender = await scoutSender();
  return sender ? { ok: true, sender } : { ok: false, error: "Could not save. Try again." };
}
