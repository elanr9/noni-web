import { createServiceClient } from "@/lib/supabase/service";

/* Creator budget invoices. The budget is agreed on a call. Creator pay is
   taken from the company's balance; when it runs low ops sends an invoice
   that fills it back up to the budget: the budget minus what is still on
   the balance and minus budget invoices not paid yet (budgetTopUp in the
   budget-billing edge function). Days and months are New York's, like the
   edge function's.

   Every invoice carries a 3% processing fee on top of the deposit. A
   company's first deposit has none: Noni pays it. Only the deposit reaches
   the balance. */

/** The processing fee on a budget invoice. Mirrors FEE_RATE in the edge function. */
export const FEE_RATE = 0.03;

/** The fee charged with a deposit, in cents. Mirrors processingFee. */
export function feeFor(amountCents: number, firstDeposit: boolean): number {
  if (firstDeposit || amountCents <= 0) return 0;
  return Math.round(amountCents * FEE_RATE);
}

/** A balance at or under this share of the budget is low. */
export const LOW_SHARE = 0.25;

export interface BalanceRow {
  companyId: string;
  name: string;
  logoPath: string | null;
  /** The agreed budget now, in cents. */
  budgetCents: number;
  /** What is left to pay creators with. */
  balanceCents: number;
  /** Budget invoices sent and not paid yet. */
  unpaidCents: number;
  /** Nothing deposited or invoiced yet, so the next invoice has no fee. */
  firstDeposit: boolean;
  /** The company has a running plan, so it can be invoiced. */
  planActive: boolean;
  /** Why the newest invoice failed, if it did. */
  error: string | null;
}

export interface SentInvoice {
  id: string;
  companyId: string;
  name: string;
  logoPath: string | null;
  /** "YYYY-MM-DD", the New York day it was sent. */
  day: string;
  amountCents: number;
  /** The processing fee charged on top of the deposit. */
  feeCents: number;
  /** First deposit: no fee was charged. */
  feeWaived: boolean;
  budgetCents: number;
  /** What was on the balance when it was sent. */
  leftCents: number;
  status: "open" | "paid";
}

export interface InvoiceData {
  balances: BalanceRow[];
  /** Sent and not paid yet, any month. */
  open: SentInvoice[];
  /** Paid, filed under the month asked for. */
  paid: SentInvoice[];
}

const ACTIVE = new Set(["active", "trialing"]);

/** "2026-11" for a date, in New York. */
export function monthKey(d: Date): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York", year: "numeric", month: "2-digit" }).format(d);
}

export function shiftMonth(key: string, by: number): string {
  const [y, m] = key.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1 + by, 1)).toISOString().slice(0, 7);
}

/** The invoice that fills the balance back up, in cents. Mirrors budgetTopUp. */
export function invoiceFor(budgetCents: number, balanceCents: number, unpaidCents: number): number {
  return Math.max(0, budgetCents - Math.max(0, balanceCents) - Math.max(0, unpaidCents));
}

/** Share of the budget still on the balance, 0 to 1. */
export function shareLeft(budgetCents: number, balanceCents: number): number {
  if (budgetCents <= 0) return 0;
  return Math.max(0, Math.min(1, balanceCents / budgetCents));
}

/** Time to refill: a quarter of the budget or less is left. */
export function isLow(budgetCents: number, balanceCents: number): boolean {
  return budgetCents > 0 && shareLeft(budgetCents, balanceCents) <= LOW_SHARE;
}

export async function getInvoices(month: string): Promise<InvoiceData> {
  const supabase = createServiceClient();
  const from = `${month}-01`;
  const to = `${shiftMonth(month, 1)}-01`;

  const [{ data: billing }, { data: companies }, { data: bills }, { data: deposits }] = await Promise.all([
    supabase
      .from("company_billing")
      .select("company_id, monthly_budget_cents, credit_balance_cents, subscription_status, billing_simulated"),
    supabase.from("companies").select("id, name, logo_path"),
    supabase
      .from("company_budget_invoices")
      .select("id, company_id, period_start, budget_cents, leftover_cents, amount_cents, fee_cents, fee_waived, status, error")
      .or(`status.in.(open,billing,failed),and(status.eq.paid,period_start.gte.${from},period_start.lt.${to})`)
      .order("period_start", { ascending: false }),
    /* Every deposit ever credited: a company in here has used its free one. */
    supabase.from("company_credit_ledger").select("company_id").eq("kind", "budget").gt("amount_cents", 0),
  ]);
  const deposited = new Set((deposits ?? []).map((d) => d.company_id as string));

  const names = new Map((companies ?? []).map((c) => [c.id as string, c.name as string]));
  const logos = new Map((companies ?? []).map((c) => [c.id as string, (c.logo_path as string | null) ?? null]));

  const unpaidBy = new Map<string, number>();
  const errorBy = new Map<string, string>();
  const open: SentInvoice[] = [];
  const paid: SentInvoice[] = [];
  for (const b of bills ?? []) {
    const id = b.company_id as string;
    const name = names.get(id);
    if (!name) continue;
    if (b.status === "failed") {
      if (!errorBy.has(id) && b.error) errorBy.set(id, b.error);
      continue;
    }
    if (b.status !== "paid") unpaidBy.set(id, (unpaidBy.get(id) ?? 0) + (b.amount_cents ?? 0));
    deposited.add(id);
    if (b.status === "billing") continue;
    (b.status === "paid" ? paid : open).push({
      id: b.id as string,
      companyId: id,
      name,
      logoPath: logos.get(id) ?? null,
      day: String(b.period_start),
      amountCents: b.amount_cents ?? 0,
      feeCents: b.fee_cents ?? 0,
      feeWaived: Boolean(b.fee_waived),
      budgetCents: b.budget_cents ?? 0,
      leftCents: b.leftover_cents ?? 0,
      status: b.status === "paid" ? "paid" : "open",
    });
  }

  const balances: BalanceRow[] = [];
  for (const b of billing ?? []) {
    const id = b.company_id as string;
    const name = names.get(id);
    if (!name) continue;
    const planActive = ACTIVE.has(String(b.subscription_status ?? ""));
    const budgetCents = Number(b.monthly_budget_cents ?? 0);
    /* Every company with a plan or a budget; test mode companies are never billed. */
    if (b.billing_simulated || (!planActive && budgetCents <= 0)) continue;
    balances.push({
      companyId: id,
      name,
      logoPath: logos.get(id) ?? null,
      budgetCents,
      balanceCents: Number(b.credit_balance_cents ?? 0),
      unpaidCents: unpaidBy.get(id) ?? 0,
      firstDeposit: !deposited.has(id),
      planActive,
      error: errorBy.get(id) ?? null,
    });
  }
  /* Lowest first: the company closest to running out leads. */
  balances.sort(
    (a, b) =>
      shareLeft(a.budgetCents, a.balanceCents) - shareLeft(b.budgetCents, b.balanceCents) ||
      a.name.localeCompare(b.name),
  );
  return { balances, open, paid };
}
