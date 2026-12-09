"use server";

export type GroupJoinResult =
  | { ok: true; token: string | null }
  | { ok: false; error: string };

/* The group link form: name + email make a creator invite through
   invite-campaign-manager (action join_link, app migration 252). No account:
   the link code is the credential, so the call runs on the service key. */
export async function joinWithLink(input: { code: string; name: string; email: string }): Promise<GroupJoinResult> {
  const name = input.name.trim();
  const email = input.email.trim();
  if (!name || !email) return { ok: false, error: "Add your name and email." };

  const key = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";
  const res = await fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/functions/v1/invite-campaign-manager`, {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, apikey: key, "Content-Type": "application/json" },
    body: JSON.stringify({ action: "join_link", code: input.code, name, email }),
    cache: "no-store",
  });
  const json = (await res.json().catch(() => null)) as { token?: string; joined?: boolean; error?: string } | null;
  if (res.ok && json?.joined) return { ok: true, token: null };
  if (res.ok && json?.token) return { ok: true, token: json.token };
  if (json?.error === "link_closed") return { ok: false, error: "This link is closed." };
  if (json?.error === "busy") return { ok: false, error: "Too many joins right now. Try again soon." };
  if (res.status === 400) return { ok: false, error: "Check your email." };
  return { ok: false, error: "That did not work. Try again." };
}
