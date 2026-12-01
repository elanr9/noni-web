"use client";

import { useEffect, useState } from "react";

import { calendlySrc, isCalendlyBooked } from "@/lib/calendly";

/* Where the app is waiting: the browser sheet closes on this address. */
const APP_RETURN = "noni://call-booked";

export function CallBooking({
  bookingUrl,
  host,
  name,
  email,
}: {
  bookingUrl: string | null;
  host: string;
  name: string;
  email: string;
}) {
  const [booked, setBooked] = useState(false);

  /* Calendly says the time is booked: hand the creator back to the app. */
  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (!isCalendlyBooked(e)) return;
      setBooked(true);
      window.setTimeout(() => window.location.assign(APP_RETURN), 900);
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, []);

  if (!bookingUrl) return null;

  return (
    <div className="fixed inset-0 bg-white font-ops">
      <iframe
        title="Book a call with Noni"
        src={calendlySrc(bookingUrl, host, { name, email, color: "#1BA6EE" })}
        className="h-full w-full border-0"
      />
      {booked ? (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-6 bg-white">
          <span className="inline-flex h-24 w-24 items-center justify-center rounded-full bg-[#1F9D5B] text-white">
            <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M5 12.5l4.5 4.5L19 7.5" />
            </svg>
          </span>
          <h1 className="m-0 text-[30px] font-bold tracking-[-0.02em] text-ink">You&apos;re booked</h1>
          <a href={APP_RETURN} className="rounded-full bg-[#1BA6EE] px-7 py-3.5 text-[17px] font-bold text-white no-underline">
            Back to Noni
          </a>
        </div>
      ) : null}
    </div>
  );
}
