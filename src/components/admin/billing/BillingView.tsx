"use client";

import {
  ArrowRight,
  Check,
  CircleAlert,
  Clock,
  CreditCard,
  Link2,
  Plus,
  Receipt,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import {
  cancelPlan,
  openBillingPortal,
  startCheckout,
  startStripeConnect,
  switchPlan,
  type BillingActionResult,
} from "@/app/admin/billing/actions";
import { Card, Chip, Label, PageHead, Pill } from "@/components/kit";
import type { AdminBilling, SubscriptionPlan } from "@/lib/admin/types";

import { yearlyDollars } from "@/lib/plans";
import type { KnownContact } from "@/components/WaitlistModal";

import { money } from "./AmountModal";
import { PlanPicker, TIER_LABEL } from "./PlanPicker";
import { SignupTrackingCard } from "./SignupTrackingCard";


/** Dollars, with cents only when there are some. */
function usd(n: number): string {
  const whole = Number.isInteger(n);
  return `$${n.toLocaleString("en-US", { minimumFractionDigits: whole ? 0 : 2, maximumFractionDigits: 2 })}`;
}

export interface OpenBudgetInvoice {
  /** Dollars due, the processing fee included. */
  amount: number;
  /** The 3% processing fee inside the amount, in dollars. */
  fee: number;
  /** First deposit: no processing fee. */
  feeWaived: boolean;
  /** Display due date, empty when Stripe gave none. */
  due: string;
  /** Stripe's hosted page where the invoice is paid. */
  url: string;
}

export function BillingView({
  companyId,
  billing,
  simulated,
  notice,
  known = null,
  budgetInvoice = null,
  focus = null,
}: {
  /** The company this page was rendered for; the actions refuse when the
      account has since switched to another one. */
  companyId: string;
  billing: AdminBilling;
  /** Dev without Stripe keys, or a pilot company: simulated billing. */
  simulated: boolean;
  /** Return-trip message from ?checkout= or ?connect= query params. */
  notice: string | null;
  /** The signed-in admin, so call requests do not ask who they are. */
  known?: KnownContact | null;
  /** Brought into view on open: Connections, from the onboarding step. */
  focus?: "connections" | null;
  /** A creator budget invoice Noni has sent that is still unpaid. */
  budgetInvoice?: OpenBudgetInvoice | null;
}) {
  const router = useRouter();
  /* The plan picker replaces the subscription card in the change-plan flow;
     with no subscription it is the subscription section. */
  const [changingPlan, setChangingPlan] = useState(false);
  const [error, setError] = useState<string | null>(notice);
  const [connecting, setConnecting] = useState(false);
  const connections = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (focus === "connections") connections.current?.scrollIntoView({ block: "center" });
  }, [focus]);

  const [portalBusy, setPortalBusy] = useState(false);

  const { subscription } = billing;
  /* Any stored plan, including one whose renewal failed. */
  const active = subscription.status !== "none";
  const paymentFailed =
    subscription.status === "past_due" || subscription.status === "unpaid";
  const annual = active && subscription.cadence === "annual";
  const limit = billing.monthlySpendLimit ?? 0;
  const pctUsed = limit > 0 ? Math.min(1, billing.spentThisMonth / limit) : 0;
  const budgetDone = limit > 0 || billing.creditBalance > 0;
  /* Everything sits on this one page. With no plan the plan picker is the
     page; pilots ops runs by hand (simulated) have no plan to buy, so they
     see the rest too. */
  const picking = !active || changingPlan;
  const showRest = !changingPlan && (active || simulated);
  const cardOnFile =
    active && subscription.cardLast4
      ? `${subscription.cardBrand} ···· ${subscription.cardLast4}`
      : null;

  /** Runs an action; false keeps the calling modal open. */
  const run = async (
    fn: () => Promise<BillingActionResult>,
  ): Promise<boolean> => {
    setError(null);
    const res = await fn();
    if (!res.ok) {
      setError(res.error);
      return false;
    }
    if (res.redirectUrl) {
      window.location.assign(res.redirectUrl);
      return true;
    }
    router.refresh();
    return true;
  };

  const purchase = async (plan: SubscriptionPlan): Promise<boolean> => {
    const done = await run(() =>
      active ? switchPlan(companyId, plan) : startCheckout(companyId, plan),
    );
    if (done) setChangingPlan(false);
    return done;
  };

  const cancel = async () => {
    const done = await run(() => cancelPlan(companyId));
    if (done) setChangingPlan(false);
  };

  const openPortal = async () => {
    if (portalBusy) return;
    setPortalBusy(true);
    await run(() => openBillingPortal(companyId));
    setPortalBusy(false);
  };

  const connect = async () => {
    if (connecting) return;
    setConnecting(true);
    await run(() => startStripeConnect(companyId));
    setConnecting(false);
  };

  return (
    <div>
      <PageHead title="Settings" />

      <div className="flex flex-col gap-3.5">
        {simulated ? (
          <Card
            pad={14}
            className="bg-fill-quiet"
            style={{ borderColor: "transparent" }}
          >
            <p className="m-0 text-[12.5px] font-semibold text-slate-500">
              Billing is running in simulated mode for your company. Checkout,
              top-ups and Connect update your billing state without charging
              anything.
            </p>
          </Card>
        ) : null}

        {error ? (
          <Card
            pad={14}
            className="flex items-center gap-3"
            style={{
              background: "var(--color-danger-soft)",
              borderColor: "transparent",
            }}
          >
            <CircleAlert size={17} className="shrink-0 text-danger" />
            <span className="flex-1 text-[13px] font-semibold text-ink">
              {error}
            </span>
            <button
              type="button"
              onClick={() => setError(null)}
              className="cursor-pointer border-none bg-transparent p-0 text-[12.5px] font-bold text-danger"
            >
              Dismiss
            </button>
          </Card>
        ) : null}

        {paymentFailed ? (
          <Card
            pad={16}
            className="flex flex-wrap items-center gap-[13px]"
            style={{
              background: "var(--color-danger-soft)",
              borderColor: "transparent",
            }}
          >
            <CircleAlert size={19} className="shrink-0 text-danger" />
            <span className="min-w-[220px] flex-1">
              <span className="block text-[14px] font-bold text-ink">
                Payment failed, update your card
              </span>
              <span className="mt-0.5 block text-[13px] font-semibold text-slate-500">
                {subscription.status === "unpaid"
                  ? "Stripe could not charge your card, so inviting creators and publishing campaigns are paused until it is updated."
                  : "Stripe could not charge your card for your plan and will retry. Update it now to keep inviting creators and publishing campaigns."}
              </span>
            </span>
            <Pill
              size="sm"
              icon={portalBusy ? Clock : CreditCard}
              onClick={() => void openPortal()}
              disabled={portalBusy}
            >
              {portalBusy ? "Opening Stripe…" : "Update card"}
            </Pill>
          </Card>
        ) : null}

        <div className={showRest && !picking ? "grid grid-cols-1 gap-3.5 lg:grid-cols-2" : "contents"}>
          <div data-tour="billing-subscription" className="min-w-0">
            {!picking ? (
              <Card pad={22} className="h-full">
                <div className="flex items-center gap-2.5">
                  <Label className="flex-1">Subscription</Label>
                  {paymentFailed ? (
                    <Chip
                      style={{
                        background: "var(--color-danger-soft)",
                        color: "var(--color-danger)",
                      }}
                    >
                      Payment failed
                    </Chip>
                  ) : subscription.status === "trialing" ? (
                    <Chip tone="blue">Trial</Chip>
                  ) : (
                    <Chip tone="green">Active</Chip>
                  )}
                </div>
                <div className="mt-3 flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
                  <span className="display whitespace-nowrap text-[30px] font-bold tracking-[-0.8px] text-ink">
                    {subscription.price > 0
                      ? money(subscription.price)
                      : "Custom"}
                    {subscription.price > 0 ? (
                      <span className="text-[15px] font-bold text-slate-400">
                        /mo
                      </span>
                    ) : null}
                  </span>
                  <span className="text-[13.5px] font-semibold text-slate-400">
                    {[
                      `${TIER_LABEL[subscription.tier]}${annual ? " annual" : " monthly"}`,
                      annual && subscription.price > 0
                        ? `billed ${money(yearlyDollars(subscription.tier, subscription.price))}/yr`
                        : null,
                      subscription.renewsAt
                        ? `renews ${subscription.renewsAt}`
                        : "invoiced by Noni",
                      cardOnFile,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                </div>
                <div className="mt-3.5 flex flex-wrap gap-2">
                  <Pill
                    size="sm"
                    variant="quiet"
                    onClick={() => setChangingPlan(true)}
                    disabled={paymentFailed}
                  >
                    Change plan
                  </Pill>
                  <Pill
                    size="sm"
                    variant={paymentFailed ? "primary" : "quiet"}
                    icon={
                      portalBusy ? Clock : paymentFailed ? CreditCard : Receipt
                    }
                    onClick={() => void openPortal()}
                    disabled={portalBusy}
                  >
                    {portalBusy
                      ? "Opening Stripe…"
                      : paymentFailed
                        ? "Update card"
                        : "Card and invoices"}
                  </Pill>
                </div>
              </Card>
            ) : (
              <>
                <PlanPicker
                  subscription={subscription}
                  simulated={simulated}
                  onChoose={purchase}
                  compact
                  known={known}
                />
                {active ? (
                  <div className="flex items-center justify-center gap-5 pt-4">
                    <button
                      type="button"
                      onClick={() => setChangingPlan(false)}
                      className="cursor-pointer border-none bg-transparent p-0 text-[13px] font-bold text-blue-700"
                    >
                      Keep current plan
                    </button>
                    <button
                      type="button"
                      onClick={() => void cancel()}
                      className="cursor-pointer border-none bg-transparent p-0 text-[13px] font-bold text-slate-400"
                    >
                      Cancel subscription
                    </button>
                  </div>
                ) : null}
              </>
            )}
          </div>

          {/* The creator budget is agreed with the Noni team during
              onboarding and invoiced. The only thing a company ever does
              here is pay the invoice Noni sent. */}
          {showRest ? (
            <div data-tour="billing-budget" className="min-w-0">
              <Card pad={0} className="h-full">
                <div
                  className={`flex flex-wrap items-center gap-x-6 gap-y-4 px-[22px] pb-5 pt-[18px] ${
                    budgetDone ? "" : "rounded-t-[inherit] bg-blue-100/40"
                  }`}
                >
                  <span className="min-w-[200px] flex-1">
                    <Label className="mb-2.5 block">Creator budget</Label>
                    <span className="display block text-[30px] font-bold tracking-[-0.8px] text-ink">
                      {limit > 0
                        ? money(limit)
                        : budgetDone
                          ? "Set by Noni"
                          : budgetInvoice
                            ? "Your budget invoice"
                            : "Your invoice is on its way"}
                      {limit > 0 ? (
                        <span className="text-[15px] font-bold text-slate-400">
                          /mo
                        </span>
                      ) : null}
                    </span>
                    {/* Only facts go under the title: what is owed and when. */}
                    {/* The button names the whole charge, so this line is
                        only when it is due and the fee inside it. One line:
                        the card must not grow the page. */}
                    {budgetInvoice && (budgetInvoice.due || budgetInvoice.fee > 0 || budgetInvoice.feeWaived) ? (
                      <span className="mt-1 block text-[14px] font-bold text-slate-500">
                        {[
                          budgetInvoice.due ? `Due ${budgetInvoice.due}` : "",
                          budgetInvoice.fee > 0 ? `${usd(budgetInvoice.fee)} fee` : "",
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                        {budgetInvoice.feeWaived ? (
                          <>
                            {budgetInvoice.due ? " · " : ""}
                            <span className="text-green">No fee</span>
                          </>
                        ) : null}
                      </span>
                    ) : null}
                  </span>
                  {budgetInvoice ? (
                    <Pill
                      size="md"
                      icon={ArrowRight}
                      onClick={() =>
                        window.open(
                          budgetInvoice.url,
                          "_blank",
                          "noopener,noreferrer",
                        )
                      }
                    >
                      Pay {usd(budgetInvoice.amount)}
                    </Pill>
                  ) : null}
                </div>
                <div className="flex flex-wrap items-center gap-4 border-t border-line px-[22px] py-4">
                  <span className="min-w-0">
                    <span className="block text-[18px] font-bold tracking-[-0.3px] text-ink">
                      {money(billing.creditBalance)}
                    </span>
                    <span className="mt-0.5 block text-[12.5px] font-semibold text-slate-400">
                      Balance left
                    </span>
                  </span>
                  <span className="h-2 min-w-[120px] flex-1 overflow-hidden bg-fill-quiet rounded-pill">
                    <span
                      className={`block h-full transition-[width] duration-[400ms] ease-om rounded-pill ${
                        pctUsed > 0.85
                          ? "bg-danger"
                          : pctUsed > 0.6
                            ? "bg-amber"
                            : "bg-blue-500"
                      }`}
                      style={{ width: Math.round(pctUsed * 100) + "%" }}
                    />
                  </span>
                  <span className="whitespace-nowrap text-[13px] font-semibold text-slate-400">
                    {money(billing.spentThisMonth)} spent this month
                  </span>
                </div>
              </Card>
            </div>
          ) : null}
        </div>

        {/* Connections: two of them, each a logo, a name and one button. */}
        {showRest ? (
          <div ref={connections} className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
            <Card pad={22} className="flex items-center gap-4">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/brand/stripe.svg" alt="" className="h-10 w-10 shrink-0" />
              <span className="min-w-0 flex-1">
                <span className="block text-[18px] font-bold tracking-[-0.3px] text-ink">
                  Stripe
                </span>
                <span className="block text-[13px] font-semibold text-slate-400">Sales</span>
              </span>
              {billing.stripeConnected ? (
                <Chip tone="green">
                  <Check size={12} /> Connected
                </Chip>
              ) : (
                <Pill
                  size="sm"
                  icon={connecting ? Clock : Link2}
                  onClick={() => void connect()}
                >
                  {connecting ? "Opening…" : "Connect"}
                </Pill>
              )}
            </Card>
            <SignupTrackingCard />
          </div>
        ) : null}

        {showRest && billing.topUpHistory.length > 0 ? (
              <Card pad={0}>
                <Label className="block px-5 pb-1.5 pt-4">
                  Budget payments
                </Label>
                {billing.topUpHistory.map((t, i) => (
                  <div
                    key={i}
                    className="flex items-center gap-3 border-t border-line px-5 py-3"
                  >
                    <span className="inline-flex h-8 w-8 items-center justify-center bg-green-soft rounded-pill">
                      <Plus size={14} className="text-green" />
                    </span>
                    <span className="flex-1 text-[14px] font-bold text-ink">
                      {money(t.amt)}
                      <span className="ml-2 font-semibold text-slate-400">
                        {t.kind === "budget"
                          ? "Budget invoice paid"
                          : "Credit added"}
                      </span>
                    </span>
                    <span className="text-[13px] font-semibold text-slate-400">
                      {t.date}
                    </span>
                  </div>
                ))}
              </Card>
        ) : null}
      </div>
    </div>
  );
}
