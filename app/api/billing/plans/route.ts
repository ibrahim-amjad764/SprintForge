// app/api/billing/plans/route.ts
import { NextRequest } from 'next/server';
import { requireSession } from '@/lib/session';
import { PLANS, PURCHASABLE_PLANS, getProviderPriceId } from '@/lib/plans';
import { getEffectivePlan } from '@/services/billing.service';
import { findScopeSubscription } from '@/lib/billing/subscription-state';
import Workspace from '@/models/Workspace';
import { connectDB } from '@/lib/db';
import { successResponse, errorResponse } from '@/utils/response';
import { apiError } from '@/utils/error-handler';

/*
GET /api/billing/plans?workspaceId=

Public-to-authenticated plan catalog for the pricing UI. Returns plan
metadata, limits, and whether each interval is purchasable (i.e. a
Stripe price is configured). No Stripe IDs or secrets are exposed —
the client only sends plan+interval back to /checkout.
*/
export async function GET(request: NextRequest) {
  try {
    const auth = await requireSession(request);
    if (auth.response) return auth.response;

    const workspaceId = request.nextUrl.searchParams.get('workspaceId');

    /*
      Workspace billing data is owner-only — same rule as
      /api/billing/subscription. Without this, plan+interval of an
      arbitrary workspace would leak through the pricing snapshot.
    */
    if (workspaceId) {
      await connectDB();
      const ws = await Workspace.findById(workspaceId).select('owner').lean();
      if (!ws || String(ws.owner) !== String(auth.user.userId)) {
        return errorResponse('Only the workspace owner can view billing', 403);
      }
    }

    const plans = PURCHASABLE_PLANS.map((id) => {
      const plan = PLANS[id];
      return {
        id: plan.id,
        name: plan.name,
        description: plan.description,
        limits: plan.limits,
        intervals: {
          month: {
            // Purchasable via ANY configured provider (Stripe or Paddle).
            purchasable:
              !!getProviderPriceId('stripe', id, 'month') ||
              !!getProviderPriceId('paddle', id, 'month'),
            priceCents: plan.displayPriceCents.month,
          },
          year: {
            purchasable:
              !!getProviderPriceId('stripe', id, 'year') ||
              !!getProviderPriceId('paddle', id, 'year'),
            priceCents: plan.displayPriceCents.year,
          },
        },
      };
    });

    const free = PLANS.FREE;
    const [currentPlan, subscription] = await Promise.all([
      getEffectivePlan(auth.user.userId, workspaceId),
      findScopeSubscription(auth.user.userId, workspaceId),
    ]);

    return successResponse({
      currentPlan,
      /*
        Normalized subscription snapshot for pricing-card decisions.
        `subscription` is the SAME document /api/billing/subscription
        returns — never a separate "latest" lookup. status/interval/
        currentPeriodEnd feed resolvePlanCardAction; provider and
        customer IDs are never exposed.
      */
      subscription: subscription
        ? {
            status: subscription.status ?? null,
            interval: subscription.interval ?? null,
            currentPeriodEnd: subscription.currentPeriodEnd ?? null,
          }
        : null,
      plans: [
        {
          id: free.id,
          name: free.name,
          description: free.description,
          limits: free.limits,
          intervals: {
            month: { purchasable: false, priceCents: free.displayPriceCents.month },
            year: { purchasable: false, priceCents: free.displayPriceCents.year },
          },
        },
        ...plans,
      ],
    });
  } catch (error) {
    return apiError(error, 'Failed to load plans');
  }
}
