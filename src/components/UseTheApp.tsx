import Image from "next/image";

import { GET_APP_HREF } from "@/lib/site-config";

/* Campaign managers work in the iPhone app; the web version is built for a
   laptop. Phones get this in place of the manager dashboard. The link is
   whatever NEXT_PUBLIC_IOS_APP_URL points at; with none set, only the line. */
export function UseTheApp() {
  return (
    <div className="flex flex-col items-center gap-4 text-center">
      <Image src="/brand/noni-logo.svg" alt="" width={44} height={44} />
      <span className="text-[18px] font-bold tracking-[-0.4px] text-ink">
        Campaign manager is in the Noni app
      </span>
      {GET_APP_HREF ? (
        <a
          href={GET_APP_HREF}
          className="inline-flex items-center justify-center bg-blue-500 px-[22px] py-3 text-[14.5px] font-bold text-white no-underline shadow-accent rounded-pill"
        >
          Get the app
        </a>
      ) : null}
    </div>
  );
}
