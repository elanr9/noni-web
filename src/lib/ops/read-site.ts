import { callEdgeFunction } from "@/lib/edge";

/* A new company's website is read the moment ops invites it, so its brain
   is ready before its admin ever opens the dashboard. Server only, and only
   after the platform admin gate: brain-ingest lets Noni's own account name
   the company. Never throws and never holds up the invite; the dashboard
   starts the read itself if this one did not take. */
export async function readSiteForCompany(companyId: string, website: string | null | undefined): Promise<void> {
  const site = (website ?? "").trim();
  if (!companyId || !site) return;
  try {
    await callEdgeFunction("brain-ingest", {
      action: "start",
      company_id: companyId,
      website: /^https?:\/\//i.test(site) ? site : `https://${site}`,
      import_legacy: false,
    });
  } catch {
    /* The dashboard's own first read covers it. */
  }
}
