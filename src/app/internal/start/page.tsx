import { StartFlow, type StartStep } from "@/components/start/StartFlow";

/* Dev preview of the first run fork (/start) at any step: ?step=choose|plans|call|paid.
   404 in production through the /internal layout. Buttons call real actions; look only. */
export default async function StartPreviewPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const step = (["choose", "plans", "call", "booked", "paid"] as const).find((s) => s === sp.step) ?? "choose";
  return (
    <StartFlow
      companyId="preview"
      companyName="Inkbound"
      firstName="Elan"
      email="you@company.com"
      themeColor={typeof sp.color === "string" ? `#${sp.color}` : null}
      bookingUrl={sp.booking === "0" ? null : "https://calendly.com/founders-usenoni/30min"}
      initialStep={step as StartStep}
      planLive={sp.live === "1"}
    />
  );
}
