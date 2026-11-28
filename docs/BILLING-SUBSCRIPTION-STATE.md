# Billing — Subscription State & Plan Action Architecture

How SprintForge decides **which subscription is real**, **what plan a
user effectively has**, and **what a pricing card should offer**.
Read this before writing any code that reads `Subscription` documents
or renders plan/pricing UI.

## The three concepts — never conflate them

| Concept | Source of truth | Notes |
|---|---|---|
| **A. Actual subscription state** | `subscriptions` collection, selected by `findScopeSubscription()` | status, interval, provider, period dates, price snapshots |
| **B. Selected pricing interval** | Pricing page toggle (`month`/`year`) | **Display only** — changes which catalog price is shown, never billing state |
| **C. Pricing-card action** | `resolvePlanCardAction()` (`lib/billing/plan-action.ts`) | `current_plan` / `switch_to_current_interval` / `upgrade` / `choose_plan` / `unavailable` |

The toggle must never determine subscription status. A user on a yearly
PRO plan who flips the toggle to "Monthly" is still on yearly PRO —
the card may *show* $19/mo as a catalog price, but the action must
reflect the real subscription.

## Subscription document selection

A billing scope (`user` + optional `workspace`) can hold **multiple**
`Subscription` documents: provider duplicates, canceled subs synced
after the live one, re-subscribes, Stripe↔Paddle migrations.

**Never** use `findOne().sort({ createdAt: -1 })` alone — a newer
*canceled* document will mask the live subscription (this exact bug
shipped and was fixed in PR #5).

Use `findScopeSubscription(userId, workspaceId?)`
(`lib/billing/subscription-state.ts`):

1. Prefer documents matching entitlement semantics (same `$or` as
   `getEffectivePlan`): `status ∈ {trialing, past_due}` OR
   `status='active' AND currentPeriodEnd > now`.
2. Fall back to the newest document when nothing is entitled, so
   fully-canceled customers still see their last billing state.

Both `GET /api/billing/subscription` and `GET /api/billing/plans`
use this helper — they always describe the **same** document.

## Effective entitlement

`getEffectivePlan(userId, workspaceId?)` (`services/billing.service.ts`)
is the authoritative plan resolver:

- Workspace subscription wins over personal (scope precedence).
- `trialing`/`past_due` → entitled.
- `active` → entitled only with a known, unexpired `currentPeriodEnd`
  (fail closed — a missed `subscription.deleted` webhook must not
  grant Pro forever).
- Everything else (`canceled`, `incomplete_expired`, missing period
  end) → not entitled.

The client-side mirror `isEntitled` inside `plan-action.ts` implements
the same rules for UI decisions; keep them in sync if entitlement
rules ever change.

## Pricing-card decision matrix

`resolvePlanCardAction({ planId, effectivePlan, subscription,
selectedInterval, purchasable })`:

| Situation | Action |
|---|---|
| `planId === effectivePlan`, entitled, interval matches toggle | `current_plan` |
| `planId === effectivePlan`, entitled, interval differs | `switch_to_current_interval` (UI-only toggle switch — no billing call) |
| `planId === effectivePlan`, not entitled, paid plan | `choose_plan` (recovery path) |
| `planId === effectivePlan` FREE / non-purchasable | `current_plan` or `unavailable` |
| Different plan, subscription currently entitled | `unavailable` — checkout would 409; **no upgrade/downgrade/interval-change flow exists** (provider portal only) |
| Different purchasable plan, effectivePlan FREE | `upgrade` |
| Different purchasable plan, effectivePlan paid but not entitled | `choose_plan` |
| `purchasable === false` | `unavailable` (unless it is the effective plan) |

### Known limitation — interval/plan changes

Checkout rejects any scope with an active/trialing/past_due/
incomplete subscription (409). There is **no** self-serve upgrade,
downgrade, or billing-interval change in the app — those go through
the Paddle customer portal / Stripe portal. The UI must keep showing
`unavailable`/`switch_to_current_interval` rather than inventing a
checkout that can only fail.

## API surface

- `GET /api/billing/plans?workspaceId=` → `{ currentPlan, subscription:{status,interval,currentPeriodEnd}|null, plans[] }`
  - `currentPlan` from `getEffectivePlan`.
  - `subscription` from `findScopeSubscription` — same doc as below.
  - Workspace scope is owner-only (403 otherwise).
- `GET /api/billing/subscription?workspaceId=` → detailed subscription
  incl. provider-verified `price`/`lastTransaction` snapshots (null on
  legacy docs — clients must hide, never substitute catalog prices).

## Provider neutrality

Nothing in the selection or decision layer is provider-specific.
`provider` is carried on the document for portal/checkout routing
only. Stripe and Paddle subscriptions flow through identical logic.

## Tests

- `__tests__/unit/lib/plan-action.test.ts` — full decision matrix.
- `__tests__/integration/api/billing.test.ts` — selection precedence,
  fallback, workspace isolation, snapshot fields.
