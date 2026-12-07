import { createServiceClient } from "@/lib/supabase/service";

/* Which companies' welcome screen this person has been through, kept on
   their own profile (profiles.onboarding_answers.company_welcome_seen) so
   it shows once per company on any device. */
const KEY = "company_welcome_seen";

async function read(userId: string): Promise<{ answers: Record<string, unknown>; seen: string[] }> {
  const { data } = await createServiceClient().from("profiles").select("onboarding_answers").eq("id", userId).maybeSingle();
  const raw = data?.onboarding_answers;
  const answers = raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const list = answers[KEY];
  return { answers, seen: Array.isArray(list) ? list.filter((v): v is string => typeof v === "string") : [] };
}

export async function sawCompanyWelcome(userId: string, companyId: string): Promise<boolean> {
  return (await read(userId)).seen.includes(companyId);
}

export async function markCompanyWelcomeSeen(userId: string, companyId: string): Promise<string | null> {
  const { answers, seen } = await read(userId);
  if (seen.includes(companyId)) return null;
  const { error } = await createServiceClient()
    .from("profiles")
    .update({ onboarding_answers: { ...answers, [KEY]: [...seen, companyId] } as never })
    .eq("id", userId);
  return error ? error.message : null;
}
