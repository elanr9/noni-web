"use server";

/* Company detail server actions. */

import { revalidatePath } from "next/cache";
import type Stripe from "stripe";

import {
  getStripe,
  PLAN_PRICING,
  readBillingRow,
  scheduleFirstBudgetBill,
  stripeChargeForPlan,
  stripePriceIdForPlan,
  STRIPE_NOT_CONFIGURED,
  writeBilling,
} from "@/lib/admin/billing";
import { getSessionProfile, isPlatformAdmin } from "@/lib/auth";
import type { SubscriptionPlan } from "@/lib/admin/types";
import { callEdgeFunction } from "@/lib/edge";
import { feeFor } from "@/lib/ops/invoices";
import { planOfferLines } from "@/lib/plans";
import { createServiceClient } from "@/lib/supabase/service";

export type CompanyActionResult = { ok: true } | { ok: false; error: string };

async function requirePlatformAdmin(): Promise<string | null> {
  const { userId, profile } = await getSessionProfile();
  if (!userId || !isPlatformAdmin(profile)) {
    return "Platform ops only.";
  }
  return null;
}

/* Every file under the company's folder, in every bucket. Storage has no
   recursive delete, so folders are walked; a folder entry has a null id. */
async function removeCompanyFiles(
  service: ReturnType<typeof createServiceClient>,
  companyId: string,
): Promise<void> {
  const { data: buckets } = await service.storage.listBuckets();
  for (const bucket of buckets ?? []) {
    const folders = [companyId];
    const files: string[] = [];
    while (folders.length > 0) {
      const folder = folders.pop()!;
      for (let offset = 0; ; offset += 1000) {
        const { data } = await service.storage
          .from(bucket.id)
          .list(folder, { limit: 1000, offset });
        for (const entry of data ?? []) {
          const path = `${folder}/${entry.name}`;
          if (entry.id === null) folders.push(path);
          else files.push(path);
        }
        if (!data || data.length < 1000) break;
      }
    }
    for (let i = 0; i < files.length; i += 100) {
      await service.storage.from(bucket.id).remove(files.slice(i, i + 100));
    }
  }
}

/** Removes the company and everything scoped to it. `companies` has no
    delete policy, so this goes through ops_delete_company with the service
    role after the platform admin gate. People keep their accounts; only
    their membership of this company goes. */
export async function removeCompany(input: {
  companyId: string;
}): Promise<CompanyActionResult> {
  const denied = await requirePlatformAdmin();
  if (denied) return { ok: false, error: denied };
  if (!input.companyId) return { ok: false, error: "Company id is required." };

  const service = createServiceClient();
  const { data, error } = await service.rpc("ops_delete_company", {
    p_company_id: input.companyId,
  });
  if (error) return { ok: false, error: error.message };
  if (data !== true) return { ok: false, error: "That company no longer exists." };

  /* The rows are gone either way; a leftover file is not worth failing on. */
  try {
    await removeCompanyFiles(service, input.companyId);
  } catch {
    /* ignored */
  }

  revalidatePath("/ops/companies");
  revalidatePath("/ops/invites");
  revalidatePath("/ops/users");
  revalidatePath("/ops");
  return { ok: true };
}

/* ── Creator budget ──
   The creator payout budget is agreed with the client on a call. Ops records
   it here and invoices the client; the company never sets it or pays for it
   from its own Billing tab. */

const MAX_BUDGET_DOLLARS = 100_000;

function wholeDollars(value: number): boolean {
  return Number.isInteger(value) && value >= 0 && value <= MAX_BUDGET_DOLLARS;
}

/** Records the monthly creator budget agreed on the call. 0 clears it. */
export async function setCreatorBudget(input: {
  companyId: string;
  dollars: number;
}): Promise<CompanyActionResult> {
  const denied = await requirePlatformAdmin();
  if (denied) return { ok: false, error: denied };
  if (!input.companyId) return { ok: false, error: "Company id is required." };
  if (!wholeDollars(input.dollars)) {
    return { ok: false, error: "Enter a whole dollar amount up to $100,000." };
  }
  const error =
    (await writeBilling(input.companyId, {
      monthly_budget_cents: input.dollars * 100,
      ...(input.dollars === 0 ? { budget_next_invoice_at: null } : {}),
    })) ?? (await scheduleFirstBudgetBill(input.companyId));
  if (error) return { ok: false, error };
  revalidatePath(`/ops/companies/${input.companyId}`);
  revalidatePath("/admin", "layout");
  return { ok: true };
}

/** Emails the company admin a Stripe invoice. A creator budget invoice
    (metadata kind "budget") adds its amount to the company's balance when
    the invoice.paid webhook sees it paid; a plan invoice (kind "plan") only
    bills the plan. Nothing is charged automatically. A budget invoice
    carries the 3% processing fee as its own line, except the company's
    first deposit, which has none. */
export async function sendBudgetInvoice(input: {
  companyId: string;
  dollars: number;
  /** "plan" bills the Noni plan itself and adds nothing to the balance. */
  kind?: "budget" | "plan";
}): Promise<CompanyActionResult & { email?: string; feeCents?: number; feeWaived?: boolean }> {
  const kind = input.kind === "plan" ? "plan" : "budget";
  const denied = await requirePlatformAdmin();
  if (denied) return { ok: false, error: denied };
  if (!input.companyId) return { ok: false, error: "Company id is required." };
  if (!wholeDollars(input.dollars) || input.dollars === 0) {
    return { ok: false, error: "Enter a whole dollar amount up to $100,000." };
  }
  const stripe = getStripe();
  if (!stripe) return { ok: false, error: STRIPE_NOT_CONFIGURED };

  const service = createServiceClient();
  const [{ data: company }, { data: member }] = await Promise.all([
    service.from("companies").select("name").eq("id", input.companyId).maybeSingle(),
    service
      .from("company_members")
      .select("profile_id")
      .eq("company_id", input.companyId)
      .eq("role", "company_admin")
      .is("removed_at", null)
      .order("created_at", { ascending: true })
      .limit(1)
      .maybeSingle(),
  ]);
  if (!company) return { ok: false, error: "That company no longer exists." };
  const adminId = (member as { profile_id: string } | null)?.profile_id;
  const email = adminId
    ? ((await service.auth.admin.getUserById(adminId)).data.user?.email ?? null)
    : null;

  try {
    const row = await readBillingRow(input.companyId);
    let customerId =
      typeof row?.stripe_customer_id === "string" && row.stripe_customer_id.startsWith("cus_")
        ? row.stripe_customer_id
        : null;
    if (!customerId) {
      if (!email) {
        return { ok: false, error: "This company has no admin to send the invoice to yet." };
      }
      const customer = await stripe.customers.create({
        name: company.name,
        email,
        metadata: { company_id: input.companyId },
      });
      customerId = customer.id;
      const saved = await writeBilling(input.companyId, { stripe_customer_id: customerId });
      if (saved) return { ok: false, error: saved };
    }

    const amountCents = input.dollars * 100;
    const first = kind === "budget" && (await isFirstDeposit(stripe, input.companyId, customerId));
    const feeCents = kind === "budget" ? feeFor(amountCents, first) : 0;
    /* credit_cents is what the paid invoice adds to the balance: the
       deposit, never the fee. */
    const metadata: Record<string, string> =
      kind === "budget"
        ? {
            company_id: input.companyId,
            kind,
            credit_cents: String(amountCents),
            fee_cents: String(feeCents),
            fee_waived: first ? "true" : "false",
          }
        : { company_id: input.companyId, kind };
    const invoice = await stripe.invoices.create({
      customer: customerId,
      collection_method: "send_invoice",
      days_until_due: 7,
      auto_advance: false,
      description:
        kind === "plan"
          ? "Your Noni plan."
          : first
            ? "Noni creator budget. Noni pays your creators from this. No processing fee on your first deposit."
            : "Noni creator budget. Noni pays your creators from this.",
      metadata,
    });
    if (!invoice.id) return { ok: false, error: "Stripe did not create the invoice." };
    await stripe.invoiceItems.create({
      customer: customerId,
      invoice: invoice.id,
      amount: amountCents,
      currency: "usd",
      description: kind === "plan" ? "Noni plan" : "Creator budget",
      metadata,
    });
    if (kind === "budget") {
      const feeLine = {
        customer: customerId,
        invoice: invoice.id,
        amount: feeCents,
        currency: "usd",
        description: first ? "Processing fee (3%), waived on your first deposit" : "Processing fee (3%)",
        metadata,
      };
      if (feeCents > 0) await stripe.invoiceItems.create(feeLine);
      /* The waived fee is a $0 line only there to be read: the invoice
         still goes out if Stripe refuses it. */
      else await stripe.invoiceItems.create(feeLine).catch(() => null);
    }
    await stripe.invoices.finalizeInvoice(invoice.id);
    const sent = await stripe.invoices.sendInvoice(invoice.id);
    revalidatePath(`/ops/companies/${input.companyId}`);
    return { ok: true, email: sent.customer_email ?? email ?? undefined, feeCents, feeWaived: first };
  } catch (err) {
    const message = err instanceof Error ? err.message : "Stripe did not answer.";
    return { ok: false, error: `The invoice could not be sent: ${message}` };
  }
}

/** True when the company has never been sent a deposit that still stands:
    nothing credited and no budget invoice out or paid. Mirrors
    isFirstDeposit in the budget-billing edge function. */
async function isFirstDeposit(stripe: Stripe, companyId: string, customerId: string): Promise<boolean> {
  const service = createServiceClient();
  const [{ count: credited }, { count: sent }] = await Promise.all([
    service
      .from("company_credit_ledger")
      .select("id", { count: "exact", head: true })
      .eq("company_id", companyId)
      .eq("kind", "budget")
      .gt("amount_cents", 0),
    service
      .from("company_budget_invoices")
      .select("id", { count: "exact", head: true })
      .eq("company_id", companyId)
      .in("status", ["open", "billing", "paid"]),
  ]);
  if ((credited ?? 0) > 0 || (sent ?? 0) > 0) return false;
  const { data } = await stripe.invoices.list({ customer: customerId, limit: 100 });
  return !data.some((i) => i.metadata?.kind === "budget" && (i.status === "open" || i.status === "paid"));
}

/* ── Invoices sent ──
   Read from Stripe, so an invoice shows the moment it is sent and turns
   Paid without waiting on the webhook. */

export type CompanyInvoice = {
  id: string;
  what: string;
  /** Dollars charged, the processing fee included. */
  amount: number;
  status: "open" | "paid" | "void";
  /** "Dec 7". */
  date: string;
  /** Stripe's hosted page for the invoice. */
  url: string | null;
};

export async function listCompanyInvoices(input: {
  companyId: string;
}): Promise<{ ok: true; invoices: CompanyInvoice[] } | { ok: false; error: string }> {
  const denied = await requirePlatformAdmin();
  if (denied) return { ok: false, error: denied };
  const stripe = getStripe();
  if (!stripe) return { ok: false, error: STRIPE_NOT_CONFIGURED };
  const row = await readBillingRow(input.companyId);
  const customerId = row?.stripe_customer_id;
  if (typeof customerId !== "string" || !customerId.startsWith("cus_")) {
    return { ok: true, invoices: [] };
  }
  try {
    const { data } = await stripe.invoices.list({ customer: customerId, limit: 40 });
    const invoices = data
      .filter((inv) => inv.status !== "draft" && inv.id)
      .map((inv): CompanyInvoice => {
        const kind = inv.metadata?.kind;
        const paid = inv.status === "paid";
        return {
          id: inv.id as string,
          what:
            kind === "budget"
              ? "Creator budget"
              : kind === "plan" || inv.billing_reason?.startsWith("subscription")
                ? "Plan"
                : "Invoice",
          amount: (paid ? inv.amount_paid : inv.amount_due) / 100,
          status: paid ? "paid" : inv.status === "open" ? "open" : "void",
          date: new Date(inv.created * 1000).toLocaleDateString("en-US", {
            month: "short",
            day: "numeric",
          }),
          url: inv.hosted_invoice_url ?? null,
        };
      });
    return { ok: true, invoices };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Stripe did not answer." };
  }
}

/* ── Plan set by ops ──
   Enterprise and Done for you are sold on a call, and any plan can be given
   to a client that pays by invoice. Ops sets the plan here; it has no Stripe
   subscription behind it and is billed with sendPlanInvoice. A company that
   bought its plan by card in Billing is left to Stripe. */

export type OpsPlan = SubscriptionPlan | "enterprise" | "none";

export async function setCompanyPlan(input: {
  companyId: string;
  plan: OpsPlan;
}): Promise<CompanyActionResult> {
  const denied = await requirePlatformAdmin();
  if (denied) return { ok: false, error: denied };
  if (!input.companyId) return { ok: false, error: "Company id is required." };
  const known =
    input.plan === "none" || input.plan === "enterprise" || input.plan in PLAN_PRICING;
  if (!known) return { ok: false, error: "Unknown plan." };

  const row = await readBillingRow(input.companyId);
  const live = row?.stripe_subscription_id;
  if (typeof live === "string" && live.startsWith("sub_")) {
    return {
      ok: false,
      error:
        "This company pays for its plan by card through Stripe. Cancel that subscription first, then set the plan here.",
    };
  }

  const error =
    input.plan === "none"
      ? await writeBilling(input.companyId, {
          subscription_status: "none",
          subscription_plan: null,
          subscription_price_cents: null,
          subscription_renews_at: null,
        })
      : await writeBilling(input.companyId, {
          subscription_status: "active",
          subscription_plan: input.plan,
          subscription_price_cents:
            input.plan === "enterprise" ? 0 : PLAN_PRICING[input.plan].monthlyPriceCents,
          subscription_renews_at: null,
          offer_plan: null,
        });
  if (error) return { ok: false, error };
  const scheduled = input.plan === "none" ? null : await scheduleFirstBudgetBill(input.companyId);
  if (scheduled) return { ok: false, error: scheduled };
  revalidatePath(`/ops/companies/${input.companyId}`);
  revalidatePath("/admin", "layout");
  return { ok: true };
}

/* ── After the call ──
   The plan agreed on the call is saved as an offer and the company admin is
   emailed a link to /start, where they start exactly that plan in Stripe
   Checkout. The creator budget (setCreatorBudget) is billed monthly from
   then on by the budget-billing edge function. */

export async function sendPlanOffer(input: {
  companyId: string;
  plan: SubscriptionPlan;
}): Promise<CompanyActionResult & { email?: string }> {
  const denied = await requirePlatformAdmin();
  if (denied) return { ok: false, error: denied };
  if (!input.companyId) return { ok: false, error: "Company id is required." };
  if (!(input.plan in PLAN_PRICING)) return { ok: false, error: "Pick a plan." };
  if (PLAN_PRICING[input.plan].tier === "managed") {
    return { ok: false, error: "Done for you is billed by invoice: set the plan, then send a plan invoice." };
  }

  const row = await readBillingRow(input.companyId);
  const live = row?.stripe_subscription_id;
  if (typeof live === "string" && live.startsWith("sub_") && row?.subscription_status !== "none") {
    return { ok: false, error: "This company already pays for a plan." };
  }
  const stripe = getStripe();
  if (stripe && !(await stripePriceIdForPlan(stripe, input.plan))) {
    return { ok: false, error: "That plan has no Stripe price yet." };
  }

  const saved = await writeBilling(input.companyId, { offer_plan: input.plan });
  if (saved) return { ok: false, error: saved };

  const budgetCents = typeof row?.monthly_budget_cents === "number" ? row.monthly_budget_cents : 0;
  const lines = planOfferLines(input.plan, budgetCents, await stripeChargeForPlan(input.plan));
  const { data, error } = await callEdgeFunction<{ ok: boolean; email?: string }>("budget-billing", {
    action: "send_offer",
    company_id: input.companyId,
    lines: [lines.plan, lines.budget].filter(Boolean),
  });
  revalidatePath(`/ops/companies/${input.companyId}`);
  if (error) return { ok: false, error: `The plan is saved but the email did not send: ${error}` };
  return { ok: true, email: data?.email };
}

/** Sends the invoice that fills the balance back up to the budget. What is
    left still counts: only the top up is billed. */
export async function billBudgetNow(input: { companyId: string }): Promise<CompanyActionResult & { text?: string }> {
  const denied = await requirePlatformAdmin();
  if (denied) return { ok: false, error: denied };
  if (!input.companyId) return { ok: false, error: "Company id is required." };
  const { data, error } = await callEdgeFunction<{
    ok: boolean;
    result?: { status: string; amount_cents?: number; fee_cents?: number } | null;
  }>("budget-billing", { action: "bill_now", company_id: input.companyId });
  revalidatePath(`/ops/companies/${input.companyId}`);
  if (error) return { ok: false, error };
  const r = data?.result;
  /* What the company is charged: the deposit plus the processing fee. */
  const cents = (r?.amount_cents ?? 0) + (r?.fee_cents ?? 0);
  const amount = `$${(cents / 100).toLocaleString("en-US", {
    minimumFractionDigits: cents % 100 ? 2 : 0,
    maximumFractionDigits: 2,
  })}`;
  const text = !r
    ? "Nothing to bill right now."
    : r.status === "skipped"
      ? "The balance covers the budget. Nothing billed."
      : r.status === "paid"
        ? `${amount} charged.`
        : r.status === "open"
          ? `${amount} billed. Waiting on payment.`
          : r.status.startsWith("already")
            ? "Already billed today."
            : "Stripe refused the bill. It is retried every 15 minutes.";
  return { ok: true, text };
}
