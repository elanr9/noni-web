import { headers } from "next/headers";

import { BOOKING_URL } from "@/lib/site-config";

import { CallBooking } from "./CallBooking";

export const metadata = { title: "Book your call · Noni", robots: { index: false } };
export const dynamic = "force-dynamic";

/* The Noni app opens this page in a browser sheet when a creator books their
   call: the team's calendar, edge to edge, and nothing else. Booking a time
   sends the app back to itself (see CallBooking). */
export default async function CallPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const one = (v: string | string[] | undefined) => (typeof v === "string" ? v.slice(0, 120) : "");
  return (
    <CallBooking
      bookingUrl={BOOKING_URL}
      host={(await headers()).get("host") ?? "usenoni.app"}
      name={one(sp.name)}
      email={one(sp.email)}
    />
  );
}
