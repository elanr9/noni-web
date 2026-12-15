import { createServiceClient } from "@/lib/supabase/service";
import type { CreatorCampaign, CreatorRow, CreatorStage } from "./creators-shared";

/* Everyone who signed up as a creator, with or without a company. The rest of
   ops reads seats, so a person who has not joined a campaign is on no list
   there. Only call this after the platform admin check. */

const PAGE = 1000;
/* The sample accounts App Review signs in with (seeded ids), not people. */
const SEEDED = "a99e0000-";

async function all<T>(read: (from: number, to: number) => PromiseLike<{ data: unknown; error: { message: string } | null }>): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await read(from, from + PAGE - 1);
    if (error) throw new Error(error.message);
    const rows = (data ?? []) as T[];
    out.push(...rows);
    if (rows.length < PAGE) return out;
  }
}

type ProfileRow = {
  id: string;
  full_name: string | null;
  avatar_path: string | null;
  phone: string | null;
  role: string;
  can_create: boolean | null;
  onboarding_answers: { profile_confirmed?: unknown } | null;
};
type DetailRow = {
  user_id: string;
  tiktok: string | null;
  instagram: string | null;
  location: string | null;
  country: string | null;
  birth_year: number | null;
  experience: string | null;
  found_via: string | null;
  niches: string[] | null;
};
type SeatRow = { company_id: string; profile_id: string; role: string; can_create: boolean | null };
type ApplicationRow = { company_id: string; creator_id: string; status: string };
type CompanyRow = { id: string; name: string; settings: { demo?: unknown; app_review_demo?: unknown } | null };

const handle = (v: string | null) => v?.trim().replace(/^@+/, "") || null;

export async function getCreators(): Promise<CreatorRow[]> {
  const db = createServiceClient();

  const users = async () => {
    const out = [];
    for (let page = 1; ; page += 1) {
      const { data, error } = await db.auth.admin.listUsers({ page, perPage: PAGE });
      if (error) throw new Error(error.message);
      out.push(...data.users);
      if (data.users.length < PAGE) return out;
    }
  };

  const [accounts, profiles, details, seats, applications, companies] = await Promise.all([
    users(),
    all<ProfileRow>((a, b) =>
      db.from("profiles").select("id, full_name, avatar_path, phone, role, can_create, onboarding_answers").order("id").range(a, b),
    ),
    all<DetailRow>((a, b) =>
      db
        .from("creator_profiles")
        .select("user_id, tiktok, instagram, location, country, birth_year, experience, found_via, niches")
        .order("user_id")
        .range(a, b),
    ),
    all<SeatRow>((a, b) =>
      db
        .from("company_members")
        .select("company_id, profile_id, role, can_create")
        .is("removed_at", null)
        .order("profile_id")
        .order("company_id")
        .range(a, b),
    ),
    all<ApplicationRow>((a, b) =>
      db.from("marketplace_applications").select("company_id, creator_id, status").order("created_at", { ascending: false }).order("id").range(a, b),
    ),
    all<CompanyRow>((a, b) => db.from("companies").select("id, name, settings").order("id").range(a, b)),
  ]);

  const profileOf = new Map(profiles.map((p) => [p.id, p]));
  const detailOf = new Map(details.map((d) => [d.user_id, d]));
  const companyOf = new Map(companies.map((c) => [c.id, c]));
  const seatsOf = Map.groupBy(
    seats.filter((s) => s.role === "creator" || s.can_create),
    (s) => s.profile_id,
  );
  const appsOf = Map.groupBy(applications, (a) => a.creator_id);

  const people = accounts.filter((u) => {
    if (u.id.startsWith(SEEDED)) return false;
    const p = profileOf.get(u.id);
    return p?.role === "creator" || p?.can_create === true || detailOf.has(u.id) || seatsOf.has(u.id);
  });

  const paths = people.flatMap((u) => profileOf.get(u.id)?.avatar_path ?? []);
  const photos = new Map<string, string>();
  for (let i = 0; i < paths.length; i += 500) {
    const { data } = await db.storage.from("avatars").createSignedUrls(paths.slice(i, i + 500), 3600);
    for (const s of data ?? []) if (s.path && s.signedUrl) photos.set(s.path, s.signedUrl);
  }

  return people.map((u): CreatorRow => {
    const p = profileOf.get(u.id);
    const d = detailOf.get(u.id);
    const mine = seatsOf.get(u.id) ?? [];
    const apps = appsOf.get(u.id) ?? [];
    const real = mine.filter((s) => {
      const settings = companyOf.get(s.company_id)?.settings;
      return !settings?.demo && !settings?.app_review_demo;
    });
    const tiktok = handle(d?.tiktok ?? null);
    const instagram = handle(d?.instagram ?? null);

    /* A finished profile is the app's own rule (my_campaign_setup). */
    const confirmed = String(p?.onboarding_answers?.profile_confirmed) === "true";
    const ready = (d?.birth_year != null || confirmed) && Boolean(tiktok || instagram);
    const stage: CreatorStage = real.length
      ? "campaign"
      : apps.some((a) => a.status === "applied" || a.status === "offered")
        ? "applied"
        : ready
          ? "profile"
          : "signed_up";

    const name = (id: string) => companyOf.get(id)?.name ?? "Company";
    const seated = new Set(mine.map((s) => s.company_id));
    const campaigns: CreatorCampaign[] = mine.map((s) => ({ name: name(s.company_id), status: "joined" }));
    const listed = new Set(seated);
    for (const a of apps) {
      if (listed.has(a.company_id)) continue;
      listed.add(a.company_id);
      campaigns.push({ name: name(a.company_id), status: a.status });
    }

    const meta = u.user_metadata?.full_name ?? u.user_metadata?.name;
    return {
      id: u.id,
      name: p?.full_name?.trim() || (typeof meta === "string" && meta.trim()) || "No name",
      email: u.email ?? null,
      phone: p?.phone ?? null,
      photo: p?.avatar_path ? (photos.get(p.avatar_path) ?? null) : null,
      tiktok,
      instagram,
      location: d?.location?.trim() || null,
      country: d?.country ?? null,
      birthYear: d?.birth_year ?? null,
      experience: d?.experience ?? null,
      foundVia: d?.found_via ?? null,
      niches: d?.niches ?? [],
      stage,
      campaigns,
      hasSeat: mine.length > 0,
      signedUp: u.created_at,
      lastSignIn: u.last_sign_in_at ?? null,
    };
  });
}
