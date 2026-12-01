import {
  asRole,
  toCompanySummaries,
  type CompanyStatusRow,
  type CompanySummary,
  type Role,
} from "@/lib/company-summary";
import { createClient } from "@/lib/supabase/server";
import { createServiceClient } from "@/lib/supabase/service";
import type { User } from "@supabase/supabase-js";

export type { CompanySummary, CompanyStatusRow, Role } from "@/lib/company-summary";
import {
  PERMISSION_DEFS,
  type PermissionKey,
  type Permissions,
} from "@/lib/permissions";

/* profiles.role is only the platform admin marker, carried here as
   `platform`. `role` is the membership in the active company; a platform
   admin who has not joined the active company (or has none) reads "admin".
   So the Noni account can also run a company: /ops asks isPlatformAdmin,
   the company dashboards ask the role. */
export type Profile = {
  id: string;
  full_name: string | null;
  role: Role | null;
  platform: boolean;
  active_company_id: string | null;
  /** For a company admin this is whether the active company's own setup is
      finished, so each new company gets its onboarding and a company that
      is already set up never sends its admin back through it. Everyone
      else reads the person's own flag. */
  onboarded: boolean;
  email?: string | null;
};

type ActiveMembership = { role: Role | null; companyOnboarded: boolean };

/* The signed-in user's seat in their active company. Read with the service
   role, keyed to the session's own user id. */
async function activeMembership(
  userId: string,
  companyId: string | null | undefined,
): Promise<ActiveMembership> {
  if (!companyId) return { role: null, companyOnboarded: false };
  const { data } = await createServiceClient()
    .from("company_members")
    .select("role, companies(onboarded_at)")
    .eq("profile_id", userId)
    .eq("company_id", companyId)
    .is("removed_at", null)
    .maybeSingle();
  const row = data as
    | { role: string | null; companies: { onboarded_at: string | null } | null }
    | null;
  return {
    role: asRole(row?.role),
    companyOnboarded: Boolean(row?.companies?.onboarded_at),
  };
}

async function toProfile(
  row: {
    id: string;
    full_name: string | null;
    active_company_id: string | null;
    onboarded: boolean | null;
  },
  platform: boolean,
  email: string | null,
): Promise<Profile> {
  const seat = await activeMembership(row.id, row.active_company_id);
  const memberRole = seat.role === "admin" ? null : seat.role;
  const role: Role | null = platform ? (memberRole ?? "admin") : memberRole;
  const personOnboarded = row.onboarded ?? false;
  return {
    id: row.id,
    full_name: row.full_name,
    role,
    platform,
    active_company_id: row.active_company_id,
    onboarded: role === "company_admin" ? seat.companyOnboarded : personOnboarded,
    email,
  };
}

export async function getSessionProfile(): Promise<{
  userId: string | null;
  profile: Profile | null;
}> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return { userId: null, profile: null };

  const { data: profile } = await supabase
    .from("profiles")
    .select("id, full_name, role, active_company_id, onboarded")
    .eq("id", user.id)
    .maybeSingle();

  const promoted = await ensurePlatformAdmin(user, profile?.role);
  if (promoted) return { userId: user.id, profile: promoted };

  let session = profile
    ? await toProfile(profile, profile.role === "admin", user.email ?? null)
    : null;

  /* The app and the website share one active company, and the app's creator
     side points it at a company the person only creates for. The website has
     nothing for a creator seat, so it moves the account back to the company
     this person runs or manages (the one they last worked in) rather than
     telling an admin to go use the app. */
  if (profile && session && !session.platform && !hasWebSeat(session)) {
    const webCompanyId = await lastWebCompany(user.id);
    if (webCompanyId && webCompanyId !== profile.active_company_id) {
      const { error } = await supabase.rpc("set_active_company", {
        p_company_id: webCompanyId,
      });
      if (!error) {
        session = await toProfile(
          { ...profile, active_company_id: webCompanyId },
          false,
          user.email ?? null,
        );
      }
    }
  }

  return {
    userId: user.id,
    profile: session
      ? session
      : {
          id: user.id,
          full_name: null,
          role: null,
          platform: false,
          active_company_id: null,
          onboarded: false,
          email: user.email,
        },
  };
}

function hasWebSeat(profile: Profile): boolean {
  return profile.role === "company_admin" || profile.role === "campaign_manager";
}

/* The company this person last worked in as its admin or campaign manager. */
async function lastWebCompany(userId: string): Promise<string | null> {
  const { data } = await createServiceClient()
    .from("company_members")
    .select("company_id")
    .eq("profile_id", userId)
    .in("role", ["company_admin", "campaign_manager"])
    .is("removed_at", null)
    .order("last_active_at", { ascending: false, nullsFirst: false })
    .limit(1);
  return data?.[0]?.company_id ?? null;
}

function platformAdminAllowList(): string[] {
  return (process.env.PLATFORM_ADMIN_EMAILS ?? "")
    .split(",")
    .map((entry) => entry.trim().toLowerCase())
    .filter((entry) => entry.length > 0);
}

/* Promotes an allow listed Google account to platform admin on sign in so
   ops access never depends on a hand run SQL statement. `currentRole` is
   undefined when no profile row exists yet. Returns the admin profile when a
   promotion happened, otherwise null. */
async function ensurePlatformAdmin(
  user: User,
  currentRole: string | null | undefined,
): Promise<Profile | null> {
  const email = user.email?.toLowerCase();
  if (!email || currentRole === "admin") return null;
  const allowList = platformAdminAllowList();
  if (allowList.length === 0 || !allowList.includes(email)) return null;

  const service = createServiceClient();
  const fullName: string | null =
    typeof user.user_metadata.full_name === "string"
      ? user.user_metadata.full_name
      : null;

  if (currentRole === undefined) {
    const { data, error } = await service
      .from("profiles")
      .insert({ id: user.id, role: "admin", full_name: fullName, onboarded: true })
      .select("id, full_name, active_company_id, onboarded")
      .single();
    if (error || !data) return null;
    return toProfile(data, true, email);
  }

  const { data, error } = await service
    .from("profiles")
    .update({ role: "admin" })
    .eq("id", user.id)
    .select("id, full_name, active_company_id, onboarded")
    .single();
  if (error || !data) return null;
  return toProfile(data, true, email);
}

export function isPlatformAdmin(profile: Profile | null): boolean {
  return profile?.platform === true;
}

/* The platform account with no seat in its active company: it belongs on
   /ops, never on a company dashboard. */
export function isPlatformOnly(profile: Profile | null): boolean {
  return profile?.platform === true && profile.role === "admin";
}

export function isCompanyAdmin(profile: Profile | null): boolean {
  return profile?.role === "company_admin";
}

export function isCampaignManager(profile: Profile | null): boolean {
  return profile?.role === "campaign_manager";
}

// Guards the /manager mutations: campaign managers, plus company admins
// who work that dashboard too (admins hold every permission implicitly).
export function canManageCampaigns(profile: Profile | null): boolean {
  return isCampaignManager(profile) || isCompanyAdmin(profile);
}

// The web dashboards serve company admins (/admin), campaign managers
// (/manager), and the platform account (/ops). Creators live in the iOS app.
export function canUseWebDashboard(profile: Profile | null): boolean {
  return isCompanyAdmin(profile) || isPlatformAdmin(profile);
}

// Mirrors SQL has_permission(): admins hold every permission implicitly,
// campaign managers read their active company_members row. RLS enforces the
// same rules server side; this is only for shaping the UI.
export async function getMemberPermissions(
  profile: Profile | null,
): Promise<Record<PermissionKey, boolean>> {
  const all = isCompanyAdmin(profile) || isPlatformAdmin(profile);
  const base = Object.fromEntries(
    PERMISSION_DEFS.map((def) => [def.key, all]),
  ) as Record<PermissionKey, boolean>;
  if (all || !profile?.active_company_id) return base;

  const supabase = await createClient();
  const { data } = await supabase
    .from("company_members")
    .select("permissions")
    .eq("company_id", profile.active_company_id)
    .eq("profile_id", profile.id)
    .is("removed_at", null)
    .maybeSingle();

  const stored = (data?.permissions ?? {}) as Permissions;
  for (const def of PERMISSION_DEFS) {
    base[def.key] = stored[def.key] === true;
  }
  return base;
}

export async function listCompanySummaries(): Promise<CompanySummary[]> {
  const supabase = await createClient();
  const { data } = await supabase.rpc("company_status_summary");
  return toCompanySummaries(data as CompanyStatusRow[] | null);
}
