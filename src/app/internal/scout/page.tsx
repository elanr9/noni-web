import { notFound } from "next/navigation";

import { AdminShell } from "@/components/admin/AdminShell";
import { ScoutView } from "@/components/scout/ScoutView";
import { loadScout, type ScoutSender } from "@/lib/scout";
import { createServiceClient } from "@/lib/supabase/service";

/* Dev preview of Scout with a real company's data (?company=<id>). 404 in
   production through the /internal layout. Actions need a real session. */
export default async function ScoutPreviewPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const sp = await searchParams;
  const id = sp.company;
  if (typeof id !== "string") notFound();
  const data = await loadScout(id);
  if (!data) notFound();
  /* No session here, so the message is shown as one of the company's own managers would send it. */
  const { data: seats } = await createServiceClient()
    .from("company_members")
    .select("profiles!inner(full_name, phone)")
    .eq("company_id", id)
    .neq("role", "creator")
    .not("profiles.phone", "is", null)
    .limit(1);
  const seat = (seats?.[0] as { profiles?: { full_name: string | null; phone: string | null } } | undefined)?.profiles;
  const sender: ScoutSender | null = seat?.phone ? { name: (seat.full_name ?? "").split(" ")[0], phone: seat.phone, title: "" } : null;
  return (
    <AdminShell companyName={data.companyName} name="Preview" people={[]} setupRemaining={0} setupComplete>
      <ScoutView initial={data} origin="http://localhost:3000" initialOpen={typeof sp.open === "string" ? sp.open : null} initialSender={sender} />
    </AdminShell>
  );
}
