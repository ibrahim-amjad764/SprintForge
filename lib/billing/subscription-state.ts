// lib/billing/subscription-state.ts
//
// Single source of truth for "which subscription document represents
// this billing scope". Multiple provider subscription docs can exist
// per scope (canceled duplicates, re-subscribes, provider migrations)
// so callers must never assume findOne()/sort(createdAt) picks the
// right one.
//
// Selection semantics mirror getEffectivePlan (services/billing.service):
//   - trialing / past_due always count as live
//   - 'active' requires an unexpired currentPeriodEnd (fail closed)
//   - when nothing is currently entitled, the newest document is the
//     fallback so canceled/expired customers still see their last
//     billing state
//
// Used by GET /api/billing/subscription and GET /api/billing/plans so
// plan catalog, subscription detail, and pricing-card decisions all
// describe the SAME document.

import { connectDB } from '@/lib/db';
import Subscription from '@/models/Subscription';

export interface ScopeSubscription {
  _id?: unknown;
  plan?: string;
  interval?: 'month' | 'year' | null;
  status?: string;
  provider?: string;
  currentPeriodEnd?: Date | string | null;
  currentPeriodStart?: Date | string | null;
  trialEnd?: Date | string | null;
  cancelAtPeriodEnd?: boolean;
  canceledAt?: Date | string | null;
  stripeCustomerId?: string | null;
  providerCustomerId?: string | null;
  providerSubscriptionId?: string | null;
  priceCents?: number | null;
  priceCurrency?: string | null;
  lastTransactionTotalCents?: number | null;
  lastTransactionCurrency?: string | null;
  lastTransactionTaxCents?: number | null;
  lastTransactionDiscountCents?: number | null;
  lastTransactionAt?: Date | string | null;
}

const SCOPE_SUBSCRIPTION_FIELDS =
  'plan interval status provider providerSubscriptionId currentPeriodStart currentPeriodEnd trialEnd cancelAtPeriodEnd canceledAt stripeCustomerId providerCustomerId priceCents priceCurrency lastTransactionTotalCents lastTransactionCurrency lastTransactionTaxCents lastTransactionDiscountCents lastTransactionAt createdAt';

export async function findScopeSubscription(
  userId: string,
  workspaceId?: string | null,
): Promise<ScopeSubscription | null> {
  await connectDB();
  const scope = { user: userId, workspace: workspaceId ?? null };
  const now = new Date();

  const live = await Subscription.find({
    ...scope,
    $or: [
      { status: { $in: ['trialing', 'past_due'] } },
      { status: 'active', currentPeriodEnd: { $gt: now } },
    ],
  })
    .sort({ createdAt: -1 })
    .select(SCOPE_SUBSCRIPTION_FIELDS)
    .lean();

  if (live[0]) return live[0] as ScopeSubscription;

  return (await Subscription.findOne(scope)
    .sort({ createdAt: -1 })
    .select(SCOPE_SUBSCRIPTION_FIELDS)
    .lean()) as ScopeSubscription | null;
}
