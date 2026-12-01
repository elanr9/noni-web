import { InvoicesView } from "@/components/ops/invoices/InvoicesView";
import { getInvoices, monthKey } from "@/lib/ops/invoices";

export const dynamic = "force-dynamic";

/* What every company has left to pay creators with, and the invoices that
   fill it back up. The month only pages the paid ones. The ops layout
   already limits /ops to the platform admin; the actions check again. */
export default async function OpsInvoicesPage({
  searchParams,
}: {
  searchParams: Promise<{ m?: string }>;
}) {
  const { m } = await searchParams;
  const now = monthKey(new Date());
  const month = m && /^\d{4}-\d{2}$/.test(m) && m <= now ? m : now;
  return <InvoicesView key={month} month={month} current={month === now} paging={Boolean(m)} data={await getInvoices(month)} />;
}
