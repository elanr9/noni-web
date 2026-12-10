import { InvoicesView } from "@/components/ops/invoices/InvoicesView";
import { OpsShell } from "@/components/ops/OpsShell";
import type { BalanceRow, SentInvoice } from "@/lib/ops/invoices";

/* Dev preview of /ops/invoices with sample rows. 404 in production through
   the /internal layout. ?m=1 opens on Paid. */
const row = (i: number, name: string, budget: number, balance: number, more: Partial<BalanceRow> = {}): BalanceRow => ({
  companyId: `c-${i}`,
  name,
  logoPath: null,
  budgetCents: budget * 100,
  balanceCents: balance * 100,
  unpaidCents: 0,
  firstDeposit: false,
  planActive: true,
  error: null,
  ...more,
});
const BALANCES: BalanceRow[] = [
  row(0, "Lumen Notes", 2000, 0, { firstDeposit: true }),
  row(1, "Stride Club", 1500, 140),
  row(2, "Pantry Pal", 0, 0),
  row(3, "Driftwood", 1000, 230, { error: "Your card was declined." }),
  row(4, "Pocket Budget", 3000, 1240),
  row(5, "Glow Lab", 500, 410),
  row(6, "Looplay", 2000, 2000),
  row(7, "Kickback", 1000, 60, { unpaidCents: 94000 }),
  row(8, "Fernway", 800, 0, { planActive: false }),
];
const bill = (i: number, name: string, day: string, amount: number, status: "open" | "paid"): SentInvoice => ({
  id: `i-${i}-${day}`,
  companyId: `c-${i}`,
  name,
  logoPath: null,
  day,
  amountCents: amount * 100,
  feeCents: i === 6 ? 0 : amount * 3,
  feeWaived: i === 6,
  budgetCents: 100000,
  leftCents: 6000,
  status,
});

export default async function OpsInvoicesPreview({ searchParams }: { searchParams: Promise<{ m?: string }> }) {
  const { m } = await searchParams;
  return (
    <OpsShell name="Riley Chen" searchData={{ companies: [], people: [], invites: [] }}>
      <InvoicesView
        month="2026-11"
        current
        paging={Boolean(m)}
        preview
        data={{
          balances: BALANCES,
          open: [bill(7, "Kickback", "2026-11-28", 940, "open")],
          paid: [bill(4, "Pocket Budget", "2026-11-12", 1760, "paid"), bill(6, "Looplay", "2026-11-03", 2000, "paid")],
        }}
      />
    </OpsShell>
  );
}
