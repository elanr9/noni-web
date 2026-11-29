"use client";

import { useRouter } from "next/navigation";

import { createClient } from "@/lib/supabase/client";

/* A quiet Sign out, for pages with nothing else to go to. */
export function SignOutLink() {
  const router = useRouter();
  const signOut = async () => {
    await createClient().auth.signOut({ scope: "local" });
    router.push("/");
    router.refresh();
  };
  return (
    <button type="button" onClick={signOut} className="cursor-pointer border-none bg-transparent text-[14px] font-bold text-slate-500 hover:text-ink">
      Sign out
    </button>
  );
}
