// app/api/billing/subscription/route.ts
import { NextRequest } from 'next/server';
import { requireSession } from '@/lib/session';
import { connectDB } from '@/lib/db';
import Subscription from '@/models/Subscription';
import Workspace from '@/models/Workspace';
import { successResponse, errorResponse } from '@/utils/response';
import { isPlanId } from '@/lib/plans';
import { apiError } from '@/utils/error-handler';

/*
GET /api/billing/subscription?workspaceId=

Returns the caller's subscription state for billing UI display.
For workspace scope, only the workspace owner may read billing data.
No Stripe secrets or sensitive customer fields are returned.
*/
export async function GET(request: NextRequest) {
  try {
    const auth = await requireSession(request);
    if (auth.response) return auth.response;

    const workspaceId = request.nextUrl.searchParams.get('workspaceId');

    if (workspaceId) {
      await connectDB();
      const ws = await Workspace.findById(workspaceId).select('owner').lean();
      if (!ws || String(ws.owner) !== String(auth.user.userId)) {
        return errorResponse('Only the workspace owner can view billing', 403);
      }
    }

    await connectDB();
    const scope = { user: auth.user.userId, workspace: workspaceId ?? null };
    const fields =
      'plan interval status currentPeriodEnd trialEnd cancelAtPeriodEnd canceledAt stripeCustomerId provider providerCustomerId priceCents priceCurrency lastTransactionTotalCents lastTransactionCurrency lastTransactionTaxCents lastTransactionDiscountCents lastTransactionAt';
    /*
      A scope can hold multiple provider subscription documents (e.g.
      a canceled duplicate synced after the live one). Display must
      follow the same entitlement semantics as getEffectivePlan —
      trialing/past_due always count, 'active' requires an unexpired
      currentPeriodEnd — so a newer canceled row can never mask the
      subscription that actually grants the plan. When nothing is
      currently entitled, fall back to the newest document so a
      fully-canceled customer still sees their last billing state.
    */
    const now = new Date();
    const live = await Subscription.find({
      ...scope,
      $or: [
        { status: { $in: ['trialing', 'past_due'] } },
        { status: 'active', currentPeriodEnd: { $gt: now } },
      ],
    })
      .sort({ createdAt: -1 })
      .select(fields)
      .lean();
    const sub =
      live[0] ??
      (await Subscription.findOne(scope)
        .sort({ createdAt: -1 })
        .select(fields)
        .lean());

    if (!sub) {
      return successResponse({
        plan: 'FREE',
        subscription: null,
        hasBillingAccount: false,
      });
    }

    return successResponse({
      plan: isPlanId(sub.plan) ? sub.plan : 'FREE',
      subscription: {
        status: sub.status,
        interval: sub.interval ?? null,
        currentPeriodEnd: sub.currentPeriodEnd ?? null,
        trialEnd: sub.trialEnd ?? null,
        cancelAtPeriodEnd: !!sub.cancelAtPeriodEnd,
        canceledAt: sub.canceledAt ?? null,
        /*
          Actual billed amounts — provider-verified snapshots only.
          `price` is the recurring subscription unit price; `lastTransaction`
          is the most recent successful charge (tax/discount inclusive).
          Both stay null on legacy docs — clients must hide, never
          substitute catalog prices.
        */
        price:
          sub.priceCents != null && sub.priceCurrency
            ? { amountCents: sub.priceCents, currency: sub.priceCurrency }
            : null,
        lastTransaction:
          sub.lastTransactionTotalCents != null
            ? {
                totalCents: sub.lastTransactionTotalCents,
                currency: sub.lastTransactionCurrency ?? null,
                taxCents: sub.lastTransactionTaxCents ?? null,
                discountCents: sub.lastTransactionDiscountCents ?? null,
                at: sub.lastTransactionAt ?? null,
              }
            : null,
      },
      // Legacy docs lack `provider` ⇒ 'stripe'. Customer IDs
      // themselves are never returned — only presence. Paddle rows
      // may carry the customer ID in the legacy stripeCustomerId
      // slot, so either field counts.
      provider: sub.provider ?? 'stripe',
      hasBillingAccount: !!(sub.stripeCustomerId || sub.providerCustomerId),
    });
  } catch (error) {
    return apiError(error, 'Failed to load subscription');
  }
}
