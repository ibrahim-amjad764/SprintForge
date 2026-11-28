// lib/billing/plan-action.ts
//
// Pure pricing-card decision function — the ONLY place UI action
// labels are derived. Client-safe: no mongoose, no env, no I/O.
//
// Three concepts are deliberately separate and must never be
// conflated:
//   A. Actual subscription state  (status/interval/entitlement)
//   B. Selected pricing interval  (the month/year toggle — display only)
//   C. Pricing-card action        (what the CTA offers)
//
// The pricing toggle NEVER determines subscription state; it only
// changes which catalog price is displayed.

export type BillingInterval = 'month' | 'year';

export type PlanCardAction =
  | 'current_plan' // exact plan + interval match — disabled
  | 'switch_to_current_interval' // right plan, wrong interval view — disabled, shows real interval
  | 'upgrade' // FREE → paid plan
  | 'choose_plan' // returning user (canceled/expired) → paid plan
  | 'unavailable'; // cannot purchase in this state

export interface PlanActionSubscription {
  status?: string | null;
  interval?: BillingInterval | string | null;
  currentPeriodEnd?: string | Date | null;
}

export interface PlanActionInput {
  planId: string;
  /** Result of getEffectivePlan for the current scope. */
  effectivePlan: string;
  /** Selected subscription snapshot from /api/billing/plans. */
  subscription: PlanActionSubscription | null;
  /** The pricing toggle's selected interval — display only. */
  selectedInterval: BillingInterval;
  /** Whether this plan+interval has a configured provider price. */
  purchasable: boolean;
  now?: Date;
}

/*
  Mirrors getEffectivePlan entitlement semantics exactly:
    trialing / past_due → entitled
    active              → entitled only with a known, unexpired
                          currentPeriodEnd (fail closed)
    everything else     → not entitled
*/
function isEntitled(
  sub: PlanActionSubscription | null,
  now: Date,
): boolean {
  if (!sub?.status) return false;
  if (sub.status === 'trialing' || sub.status === 'past_due') return true;
  if (sub.status !== 'active') return false;
  return !!sub.currentPeriodEnd && new Date(sub.currentPeriodEnd) > now;
}

export function resolvePlanCardAction(input: PlanActionInput): PlanCardAction {
  const { planId, effectivePlan, subscription, selectedInterval, purchasable } = input;
  const now = input.now ?? new Date();

  // Non-purchasable cards (FREE, unconfigured prices) can never start
  // checkout — they are either the effective plan or unavailable.
  if (!purchasable) {
    return planId === effectivePlan ? 'current_plan' : 'unavailable';
  }

  if (planId === effectivePlan) {
    if (isEntitled(subscription, now)) {
      // Entitled but interval unknown → can't compare, stay truthful.
      if (!subscription?.interval) return 'current_plan';
      return subscription.interval === selectedInterval
        ? 'current_plan'
        : 'switch_to_current_interval';
    }
    // Paid plan matching effectivePlan without a live subscription is
    // an inconsistent projection — offer re-checkout rather than a
    // dead "Current plan" label. FREE has no checkout, so it stays
    // current_plan.
    return planId === 'FREE' ? 'current_plan' : 'choose_plan';
  }

  /*
    A different purchasable plan while a subscription is currently
    entitled: checkout rejects this scope with 409 (an active
    subscription already exists) and no upgrade/downgrade/billing-
    interval-change operation exists in the current architecture —
    changes go through the provider portal. Report 'unavailable'
    rather than offering a CTA that can only fail.
  */
  if (isEntitled(subscription, now)) return 'unavailable';

  // No live subscription: canceled/expired users pick a plan again;
  // FREE users upgrade.
  return effectivePlan === 'FREE' ? 'upgrade' : 'choose_plan';
}
