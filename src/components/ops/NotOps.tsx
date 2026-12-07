"use client";

import { useState } from "react";

import { listStoredAccounts, rememberCurrentAccount, switchToAccount } from "@/lib/accounts";
import { createClient } from "@/lib/supabase/client";

/* /ops opened by an account that is not Noni's. Usually the Noni account
   was here a moment ago and another one signed in over it from another tab,
   so one press goes back: the remembered Noni session, else Google. */
export function NotOps({ email }: { email: string | null }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const switchBack = async () => {
    setBusy(true);
    setError(null);
    const supabase = createClient();
    const noni = listStoredAccounts().find((a) => a.role === "admin");
    if (noni) {
      try {
        await switchToAccount(supabase, noni.userId);
        window.location.reload();
        return;
      } catch {
        /* The remembered session ran out: sign in again below. */
      }
    }
    await rememberCurrentAccount(supabase);
    const next = window.location.pathname + window.location.search;
    const { data, error: oauthError } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(next)}&add=1`,
        skipBrowserRedirect: true,
      },
    });
    if (oauthError || !data.url) {
      setBusy(false);
      setError(oauthError?.message ?? "Google sign in did not open.");
      return;
    }
    window.location.assign(data.url);
  };

  return (
    <div className="flex min-h-dvh items-center justify-center bg-soft px-5">
      <div className="w-full max-w-md rounded-[28px] border border-line bg-white p-8 text-center shadow-sm">
        <h1 className="display text-3xl font-semibold text-ink">Not the Noni account</h1>
        {email ? <p className="mt-3 truncate text-[15px] text-muted">Signed in as {email}</p> : null}
        <button
          type="button"
          disabled={busy}
          onClick={() => void switchBack()}
          className="mt-6 inline-flex cursor-pointer rounded-full border-none bg-ink px-5 py-3 text-sm font-bold text-white disabled:opacity-50"
        >
          {busy ? "Switching…" : "Switch to Noni"}
        </button>
        {error ? (
          <p role="alert" className="mb-0 mt-3 text-[13px] font-semibold text-danger">
            {error}
          </p>
        ) : null}
      </div>
    </div>
  );
}
