import Image from "next/image";
import { redirect } from "next/navigation";

import { GetTheApp } from "@/components/GetTheApp";
import { IOS_APP_AVAILABILITY, IOS_APP_URL } from "@/lib/site-config";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Get the app" };
export const dynamic = "force-dynamic";

/* The one link for getting Noni on an iPhone, signed in or not: the code on
   a laptop opens this, and so does every "Get the app" button on a phone.
   Walks through TestFlight one step at a time while Noni is in beta. */
export default async function GetPage() {
  if (IOS_APP_AVAILABILITY === "app_store" && IOS_APP_URL) redirect(IOS_APP_URL);
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  /* No public link yet: an invite goes to an email, so that needs an account. */
  if (IOS_APP_AVAILABILITY === "invite_only" && !user) redirect("/login?next=/get");

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-[#fbfbfc] px-5 py-10 font-ops">
      <div className="w-full max-w-[440px]">
        <div className="flex items-center justify-center gap-[9px]">
          <Image src="/brand/noni-logo.svg" alt="" width={30} height={30} />
          <span className="text-[20px] font-bold tracking-[-0.6px] text-ink">noni</span>
        </div>
        <div className="mt-8 rounded-[20px] border border-line bg-white p-5">
          <GetTheApp email={user?.email ?? ""} source="get" look="ops" />
        </div>
      </div>
    </div>
  );
}
