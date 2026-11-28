// __tests__/unit/lib/plan-action.test.ts
//
// Pure decision-matrix coverage for resolvePlanCardAction — the
// single source of truth for pricing-card CTAs. Mirrors the
// SprintForge billing spec: actual subscription state, selected
// interval, and card action are three separate concepts.

import {
  resolvePlanCardAction,
  type PlanActionInput,
} from '@/lib/billing/plan-action';

const NOW = new Date('2026-11-28T00:00:00Z');
const FUTURE = '2027-11-27T19:43:46.403Z';
const PAST = '2026-11-27T19:43:46.403Z';

function input(overrides: Partial<PlanActionInput>): PlanActionInput {
  return {
    planId: 'PRO',
    effectivePlan: 'FREE',
    subscription: null,
    selectedInterval: 'month',
    purchasable: true,
    now: NOW,
    ...overrides,
  };
}

const activeYearly = {
  status: 'active',
  interval: 'year',
  currentPeriodEnd: FUTURE,
};
const activeMonthly = {
  status: 'active',
  interval: 'month',
  currentPeriodEnd: FUTURE,
};

describe('resolvePlanCardAction — active subscriptions', () => {
  it('PRO yearly + yearly selected → current_plan', () => {
    expect(
      resolvePlanCardAction(
        input({
          effectivePlan: 'PRO',
          subscription: activeYearly,
          selectedInterval: 'year',
        }),
      ),
    ).toBe('current_plan');
  });

  it('PRO yearly + monthly selected → switch_to_current_interval (never current_plan)', () => {
    expect(
      resolvePlanCardAction(
        input({
          effectivePlan: 'PRO',
          subscription: activeYearly,
          selectedInterval: 'month',
        }),
      ),
    ).toBe('switch_to_current_interval');
  });

  it('PRO monthly + monthly selected → current_plan', () => {
    expect(
      resolvePlanCardAction(
        input({
          effectivePlan: 'PRO',
          subscription: activeMonthly,
          selectedInterval: 'month',
        }),
      ),
    ).toBe('current_plan');
  });

  it('PRO monthly + yearly selected → switch_to_current_interval', () => {
    expect(
      resolvePlanCardAction(
        input({
          effectivePlan: 'PRO',
          subscription: activeMonthly,
          selectedInterval: 'year',
        }),
      ),
    ).toBe('switch_to_current_interval');
  });
});

describe('resolvePlanCardAction — lifecycle states', () => {
  it('FREE user → upgrade on purchasable paid plan', () => {
    expect(resolvePlanCardAction(input({}))).toBe('upgrade');
  });

  it('FREE user on FREE card → current_plan', () => {
    expect(
      resolvePlanCardAction(
        input({ planId: 'FREE', effectivePlan: 'FREE', purchasable: false }),
      ),
    ).toBe('current_plan');
  });

  it('canceled PRO (effectivePlan FREE fallback) → choose_plan/upgrade path, never current_plan', () => {
    const canceled = {
      status: 'canceled',
      interval: 'year',
      currentPeriodEnd: PAST,
    };
    // effectivePlan resolves FREE once the sub is canceled.
    expect(
      resolvePlanCardAction(
        input({ effectivePlan: 'FREE', subscription: canceled }),
      ),
    ).toBe('upgrade');
  });

  it('expired PRO (active status but period ended) → not entitled → upgrade', () => {
    const expired = {
      status: 'active',
      interval: 'year',
      currentPeriodEnd: PAST,
    };
    expect(
      resolvePlanCardAction(
        input({ effectivePlan: 'FREE', subscription: expired, selectedInterval: 'year' }),
      ),
    ).toBe('upgrade');
  });

  it('active status with missing period end fails closed → not entitled', () => {
    const noPeriod = { status: 'active', interval: 'year', currentPeriodEnd: null };
    expect(
      resolvePlanCardAction(
        input({ effectivePlan: 'FREE', subscription: noPeriod }),
      ),
    ).toBe('upgrade');
  });

  it('trialing PRO counts as entitled → current_plan on matching interval', () => {
    const trialing = { status: 'trialing', interval: 'month', currentPeriodEnd: null };
    expect(
      resolvePlanCardAction(
        input({ effectivePlan: 'PRO', subscription: trialing, selectedInterval: 'month' }),
      ),
    ).toBe('current_plan');
  });

  it('past_due PRO counts as entitled → current_plan', () => {
    const pastDue = { status: 'past_due', interval: 'year', currentPeriodEnd: PAST };
    expect(
      resolvePlanCardAction(
        input({ effectivePlan: 'PRO', subscription: pastDue, selectedInterval: 'year' }),
      ),
    ).toBe('current_plan');
  });
});

describe('resolvePlanCardAction — plan changes & availability', () => {
  it('entitled PRO user viewing TEAM → unavailable (checkout would 409; no upgrade flow exists)', () => {
    expect(
      resolvePlanCardAction(
        input({
          planId: 'TEAM',
          effectivePlan: 'PRO',
          subscription: activeYearly,
          selectedInterval: 'year',
        }),
      ),
    ).toBe('unavailable');
  });

  it('entitled PRO user viewing FREE → unavailable (downgrade unsupported)', () => {
    expect(
      resolvePlanCardAction(
        input({
          planId: 'FREE',
          effectivePlan: 'PRO',
          subscription: activeYearly,
          purchasable: false,
        }),
      ),
    ).toBe('unavailable');
  });

  it('unconfigured purchasable=false paid plan → unavailable for FREE user', () => {
    expect(
      resolvePlanCardAction(input({ purchasable: false })),
    ).toBe('unavailable');
  });

  it('canceled PRO user (effectivePlan still PRO edge) → choose_plan', () => {
    // Defensive: effectivePlan paid but subscription not entitled.
    expect(
      resolvePlanCardAction(
        input({
          effectivePlan: 'PRO',
          subscription: { status: 'canceled', interval: 'year', currentPeriodEnd: PAST },
        }),
      ),
    ).toBe('choose_plan');
  });
});

describe('resolvePlanCardAction — provider & scope neutrality', () => {
  it('decision is provider-agnostic (paddle vs stripe identical inputs → identical output)', () => {
    // Provider is not an input — by construction no provider-specific
    // branch can exist. This test documents that contract.
    const a = resolvePlanCardAction(
      input({ effectivePlan: 'PRO', subscription: activeYearly, selectedInterval: 'month' }),
    );
    const b = resolvePlanCardAction(
      input({ effectivePlan: 'PRO', subscription: { ...activeYearly }, selectedInterval: 'month' }),
    );
    expect(a).toBe(b);
    expect(a).toBe('switch_to_current_interval');
  });

  it('toggle change never alters subscription state inputs', () => {
    // Same subscription, two toggle positions → only the action for
    // the matching interval becomes current_plan.
    const sub = activeYearly;
    const monthView = resolvePlanCardAction(
      input({ effectivePlan: 'PRO', subscription: sub, selectedInterval: 'month' }),
    );
    const yearView = resolvePlanCardAction(
      input({ effectivePlan: 'PRO', subscription: sub, selectedInterval: 'year' }),
    );
    expect(monthView).toBe('switch_to_current_interval');
    expect(yearView).toBe('current_plan');
  });
});
