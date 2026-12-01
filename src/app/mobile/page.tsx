import Image from "next/image";
import { redirect } from "next/navigation";

import { GetTheApp } from "@/components/GetTheApp";
import { SignOutLink } from "@/components/SignOutLink";
import { getSessionProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Noni is on the app" };
export const dynamic = "force-dynamic";

/* Where a creator lands anywhere on the website once signed in: creators use
   Noni on the mobile app only. The website is for companies. */
export default async function MobileOnlyPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { profile } = await getSessionProfile();
  /* Anyone who runs or manages a company belongs on its dashboard. */
  if (profile?.platform || profile?.role === "company_admin" || profile?.role === "campaign_manager") {
    redirect("/dash");
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#fbfbfc] px-5 py-10 font-ops">
      <div className="w-full max-w-[440px]">
        <div className="flex items-center justify-center gap-[9px]">
          <Image src="/brand/noni-logo.svg" alt="" width={30} height={30} />
          <span className="text-[20px] font-bold tracking-[-0.6px] text-ink">noni</span>
        </div>
        <h1 className="display m-0 mt-8 text-center text-[30px] font-bold tracking-[-0.02em] text-ink">Noni is on the app</h1>
        <p className="m-0 mt-3 text-center text-[16px] font-medium leading-[1.5] text-slate-500">Creators can only use Noni on the mobile app.</p>
        <div className="mt-6 rounded-[20px] border border-line bg-white p-5">
          <GetTheApp email={user.email ?? ""} name={profile?.full_name ?? ""} source="creator_web" look="ops" />
        </div>
        <div className="mt-5 text-center">
          <SignOutLink />
        </div>
      </div>
    </div>
  );
}
