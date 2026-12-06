/**
 * 🔒 Publishing a café through Stripe (#4), against the test database.
 *
 * Drives the ONE seam: handleStripeEvent(event), with plain fake events (as if already
 * verified by the webhook route). No Stripe keys, no network. Each test checks what the
 * café looks like afterwards, not which functions ran.
 */
import { randomUUID } from 'node:crypto'
import { eq, inArray } from 'drizzle-orm'
import type Stripe from 'stripe'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import {
  cafeStatusForSubscription,
  handleStripeEvent,
  isEligibleForTrial,
  loadPublishState,
  openBillingPortal,
  startCheckout,
} from '#/server/billing'
import { addUserToCafe } from '#/server/admin'
import { organization } from '#/server/db/auth-schema'
import { closeDb, db } from '#/server/db/index'
import { cafes, stripeEvents } from '#/server/db/schema'
import { forCafe } from '#/server/db/tenant'
import { AccessError } from '#/server/session'
import { BillingConfigError } from '#/server/stripe'
import { createCafeFixture, deleteCreatedCafes, deleteTestUsers, testEmail } from './helpers'

/** A café as it is right before Checkout: a Draft with a Stripe customer of its own. */
async function draftCafeWithCustomer(label: string) {
  const fixture = await createCafeFixture(label)
  const customerId = `cus_test_${randomUUID()}`
  await db
    .update(cafes)
    .set({ status: 'draft', onboardedAt: new Date(), stripeCustomerId: customerId })
    .where(eq(cafes.id, fixture.cafeId))
  return { cafeId: fixture.cafeId, customerId }
}

async function cafeRow(cafeId: string) {
  const [row] = await db.select().from(cafes).where(eq(cafes.id, cafeId))
  return row!
}

const createdEventIds: string[] = []
let clock = Math.floor(Date.now() / 1000)

/** A Stripe event as the webhook would receive it. `created` increases unless given. */
function stripeEvent(type: string, object: object, created = ++clock): Stripe.Event {
  const id = `evt_test_${randomUUID()}`
  createdEventIds.push(id)
  return { id, object: 'event', type, created, data: { object } } as unknown as Stripe.Event
}

function subscriptionEvent(
  type: 'customer.subscription.created' | 'customer.subscription.updated',
  customerId: string,
  status: string,
  extra: { id?: string; cafeId?: string; trialEnd?: number; created?: number } = {},
) {
  return stripeEvent(
    type,
    {
      id: extra.id ?? `sub_test_${customerId}`,
      object: 'subscription',
      customer: customerId,
      status,
      trial_end: extra.trialEnd ?? null,
      metadata: extra.cafeId ? { cafeId: extra.cafeId } : {},
      items: { data: [{ current_period_end: clock + 30 * 86_400 }] },
    },
    extra.created,
  )
}

function checkoutCompleted(customerId: string, cafeId: string, subscriptionId: string) {
  return stripeEvent('checkout.session.completed', {
    id: `cs_test_${randomUUID()}`,
    object: 'checkout.session',
    mode: 'subscription',
    customer: customerId,
    client_reference_id: cafeId,
    subscription: subscriptionId,
  })
}

beforeEach(() => {
  clock += 60
})

afterAll(async () => {
  for (const id of createdEventIds) await db.delete(stripeEvents).where(eq(stripeEvents.id, id))
  await deleteCreatedCafes()
  await closeDb()
})

describe('cafeStatusForSubscription', () => {
  it('a Trial or a paid subscription makes the café Active', () => {
    expect(cafeStatusForSubscription('trialing', 'draft')).toBe('active')
    expect(cafeStatusForSubscription('active', 'draft')).toBe('active')
    expect(cafeStatusForSubscription('active', 'suspended')).toBe('active')
  })

  it('the free Trial is for a café that was never published', () => {
    expect(isEligibleForTrial({ status: 'draft' })).toBe(true) // even after a failed first try
    expect(isEligibleForTrial({ status: 'suspended' })).toBe(false) // coming back pays from day one
    expect(isEligibleForTrial({ status: 'active' })).toBe(false)
  })

  it('an incomplete subscription leaves the café as it is', () => {
    expect(cafeStatusForSubscription('incomplete', 'draft')).toBe('draft')
  })

  // The whole table from issue #6, row by row: [Stripe status, café before, café after].
  it.each([
    ['trialing', 'draft', 'active'],
    ['active', 'suspended', 'active'],
    ['past_due', 'active', 'active'], // a failing card keeps the café Active while Stripe retries
    ['canceled', 'active', 'suspended'],
    ['unpaid', 'active', 'suspended'],
    ['incomplete_expired', 'active', 'suspended'],
    ['paused', 'active', 'suspended'],
    ['canceled', 'draft', 'draft'], // never published: stays a Draft
    ['unpaid', 'draft', 'draft'],
    ['incomplete_expired', 'draft', 'draft'],
    ['canceled', 'suspended', 'suspended'],
    ['incomplete', 'active', 'active'],
    ['incomplete', 'suspended', 'suspended'],
  ] as const)('Stripe %s turns a %s café into %s', (stripeStatus, before, after) => {
    expect(cafeStatusForSubscription(stripeStatus, before)).toBe(after)
  })
})

describe('handleStripeEvent: publishing', () => {
  it('Checkout + a trialing subscription turns a Draft into an Active café', async () => {
    const A = await draftCafeWithCustomer('pub-a')
    const subId = `sub_test_${randomUUID()}`
    const trialEnd = clock + 30 * 86_400

    expect(await handleStripeEvent(checkoutCompleted(A.customerId, A.cafeId, subId))).toBe('applied')
    expect((await cafeRow(A.cafeId)).stripeSubscriptionId).toBe(subId)
    expect((await cafeRow(A.cafeId)).status).toBe('draft') // the status comes with the subscription

    const created = subscriptionEvent('customer.subscription.created', A.customerId, 'trialing', {
      id: subId,
      cafeId: A.cafeId,
      trialEnd,
    })
    expect(await handleStripeEvent(created)).toBe('applied')

    const row = await cafeRow(A.cafeId)
    expect(row.status).toBe('active')
    expect(row.stripeSubscriptionId).toBe(subId)
    expect(row.subscriptionStatus).toBe('trialing')
    expect(row.subscriptionPeriodEnd?.getTime()).toBe(trialEnd * 1000)
  })

  it('works when the subscription event arrives BEFORE Checkout completed', async () => {
    const A = await draftCafeWithCustomer('pub-order')
    const subId = `sub_test_${randomUUID()}`
    await handleStripeEvent(subscriptionEvent('customer.subscription.created', A.customerId, 'trialing', { id: subId }))
    await handleStripeEvent(checkoutCompleted(A.customerId, A.cafeId, subId))
    const row = await cafeRow(A.cafeId)
    expect(row.status).toBe('active')
    expect(row.stripeSubscriptionId).toBe(subId)
  })
})

describe('handleStripeEvent: safety', () => {
  it('handles the same event id only once', async () => {
    const A = await draftCafeWithCustomer('dup')
    const event = subscriptionEvent('customer.subscription.created', A.customerId, 'trialing')
    expect(await handleStripeEvent(event)).toBe('applied')

    // Make the café look different, then replay the SAME event: it must not be re-applied.
    await db.update(cafes).set({ status: 'draft' }).where(eq(cafes.id, A.cafeId))
    expect(await handleStripeEvent(event)).toBe('duplicate')
    expect((await cafeRow(A.cafeId)).status).toBe('draft')
  })

  it('an older event arriving after a newer one changes nothing', async () => {
    const A = await draftCafeWithCustomer('stale')
    const older = subscriptionEvent('customer.subscription.updated', A.customerId, 'incomplete')
    const newer = subscriptionEvent('customer.subscription.updated', A.customerId, 'trialing')

    expect(await handleStripeEvent(newer)).toBe('applied')
    expect(await handleStripeEvent(older)).toBe('stale')
    const row = await cafeRow(A.cafeId)
    expect(row.subscriptionStatus).toBe('trialing')
    expect(row.status).toBe('active')
  })

  it('an event for a Stripe customer no café has changes nothing', async () => {
    const A = await draftCafeWithCustomer('unknown')
    const before = await cafeRow(A.cafeId)
    const event = subscriptionEvent('customer.subscription.created', `cus_test_${randomUUID()}`, 'active')
    expect(await handleStripeEvent(event)).toBe('unknown-customer')
    expect(await cafeRow(A.cafeId)).toEqual(before)
  })

  it('event types we do not use are acknowledged and ignored', async () => {
    const event = stripeEvent('invoice.paid', { id: 'in_test', object: 'invoice' })
    expect(await handleStripeEvent(event)).toBe('ignored')
  })

  it('🔒 an event for café A never changes café B', async () => {
    const A = await draftCafeWithCustomer('iso-a')
    const B = await draftCafeWithCustomer('iso-b')
    const beforeB = await cafeRow(B.cafeId)

    await handleStripeEvent(subscriptionEvent('customer.subscription.created', A.customerId, 'trialing'))

    expect((await cafeRow(A.cafeId)).status).toBe('active')
    expect(await cafeRow(B.cafeId)).toEqual(beforeB)
  })

  it("🔒 metadata naming café B on café A's customer is refused", async () => {
    const A = await draftCafeWithCustomer('meta-a')
    const B = await draftCafeWithCustomer('meta-b')
    const event = subscriptionEvent('customer.subscription.created', A.customerId, 'active', {
      cafeId: B.cafeId,
    })
    expect(await handleStripeEvent(event)).toBe('mismatch')
    expect((await cafeRow(A.cafeId)).status).toBe('draft')
    expect((await cafeRow(B.cafeId)).status).toBe('draft')
  })

  it('🔒 a Checkout session naming another café is refused', async () => {
    const A = await draftCafeWithCustomer('cs-a')
    const B = await draftCafeWithCustomer('cs-b')
    const event = checkoutCompleted(A.customerId, B.cafeId, `sub_test_${randomUUID()}`)
    expect(await handleStripeEvent(event)).toBe('mismatch')
    expect((await cafeRow(A.cafeId)).stripeSubscriptionId).toBeNull()
    expect((await cafeRow(B.cafeId)).stripeSubscriptionId).toBeNull()
  })
})

describe('startCheckout: never pay twice', () => {
  it('refuses a café that already has a Subscription, before any call to Stripe', async () => {
    const A = await draftCafeWithCustomer('twice')
    await handleStripeEvent(subscriptionEvent('customer.subscription.created', A.customerId, 'incomplete'))

    // Still a Draft (incomplete changes nothing), but a Subscription exists: no second Checkout.
    expect((await cafeRow(A.cafeId)).status).toBe('draft')
    await expect(startCheckout(A.cafeId, { email: 'owner@example.com' })).rejects.toMatchObject({
      code: 'ALREADY_SUBSCRIBED',
    })
  })
})

describe('handleStripeEvent: a café follows its Subscription (#6)', () => {
  it('payment problem keeps it Active, cancellation suspends it, paying again brings it back', async () => {
    const A = await draftCafeWithCustomer('life')
    const first = `sub_test_${randomUUID()}`
    const event = (type: 'customer.subscription.created' | 'customer.subscription.updated', status: string, id = first) =>
      subscriptionEvent(type, A.customerId, status, { id })

    await handleStripeEvent(event('customer.subscription.created', 'active'))
    expect((await cafeRow(A.cafeId)).status).toBe('active')

    await handleStripeEvent(event('customer.subscription.updated', 'past_due'))
    expect((await cafeRow(A.cafeId)).status).toBe('active') // Stripe is retrying the card

    await handleStripeEvent(
      stripeEvent('customer.subscription.deleted', {
        id: first,
        object: 'subscription',
        customer: A.customerId,
        status: 'canceled',
        metadata: {},
        items: { data: [] },
      }),
    )
    expect((await cafeRow(A.cafeId)).status).toBe('suspended')
    // Ended: Publier is offered again, and Checkout is no longer refused as "already subscribed".
    expect((await loadPublishState(A.cafeId)).hasSubscription).toBe(false)
    await expect(startCheckout(A.cafeId, { email: 'owner@example.com' })).rejects.not.toMatchObject({
      code: 'ALREADY_SUBSCRIBED',
    })

    // Paying again creates a NEW subscription: the café adopts it and is Active again.
    const second = `sub_test_${randomUUID()}`
    await handleStripeEvent(event('customer.subscription.created', 'active', second))
    const row = await cafeRow(A.cafeId)
    expect(row.status).toBe('active')
    expect(row.stripeSubscriptionId).toBe(second)
  })

  it('unpaid suspends the café; paying the invoice brings it back (same subscription)', async () => {
    const A = await draftCafeWithCustomer('unpaid')
    const sub = `sub_test_${randomUUID()}`
    await handleStripeEvent(subscriptionEvent('customer.subscription.created', A.customerId, 'active', { id: sub }))
    await handleStripeEvent(subscriptionEvent('customer.subscription.updated', A.customerId, 'unpaid', { id: sub }))
    expect((await cafeRow(A.cafeId)).status).toBe('suspended')
    // Still has its (unpaid) Subscription: fixed by paying it, never by subscribing twice.
    expect((await loadPublishState(A.cafeId)).hasSubscription).toBe(true)

    await handleStripeEvent(subscriptionEvent('customer.subscription.updated', A.customerId, 'active', { id: sub }))
    expect((await cafeRow(A.cafeId)).status).toBe('active')
  })

  it('an older cancellation arriving after a newer payment changes nothing', async () => {
    const A = await draftCafeWithCustomer('stale-cancel')
    const sub = `sub_test_${randomUUID()}`
    const olderCancel = subscriptionEvent('customer.subscription.updated', A.customerId, 'canceled', { id: sub })
    const newerActive = subscriptionEvent('customer.subscription.updated', A.customerId, 'active', { id: sub })

    expect(await handleStripeEvent(newerActive)).toBe('applied')
    expect(await handleStripeEvent(olderCancel)).toBe('stale')
    expect((await cafeRow(A.cafeId)).status).toBe('active')
  })

  it("🔒 events about the café's OLD subscription never take it back after it subscribed again", async () => {
    const A = await draftCafeWithCustomer('old-sub')
    const old = `sub_test_old_${randomUUID()}`
    const current = `sub_test_new_${randomUUID()}`
    await handleStripeEvent(subscriptionEvent('customer.subscription.created', A.customerId, 'active', { id: old }))
    await handleStripeEvent(subscriptionEvent('customer.subscription.updated', A.customerId, 'canceled', { id: old }))
    await handleStripeEvent(subscriptionEvent('customer.subscription.created', A.customerId, 'active', { id: current }))
    expect((await cafeRow(A.cafeId)).stripeSubscriptionId).toBe(current)

    // A NEWER event about the old, ended subscription (e.g. edited in Stripe): ignored.
    const late = subscriptionEvent('customer.subscription.updated', A.customerId, 'canceled', { id: old })
    expect(await handleStripeEvent(late)).toBe('not-current')
    const row = await cafeRow(A.cafeId)
    expect(row.status).toBe('active')
    expect(row.stripeSubscriptionId).toBe(current)
  })

  it('paying again: Checkout completed links the new subscription at once (no second "Réactiver")', async () => {
    const A = await draftCafeWithCustomer('relink')
    const old = `sub_test_${randomUUID()}`
    await handleStripeEvent(subscriptionEvent('customer.subscription.created', A.customerId, 'active', { id: old }))
    await handleStripeEvent(subscriptionEvent('customer.subscription.updated', A.customerId, 'canceled', { id: old }))
    expect((await loadPublishState(A.cafeId)).hasSubscription).toBe(false)

    const fresh = `sub_test_${randomUUID()}`
    await handleStripeEvent(checkoutCompleted(A.customerId, A.cafeId, fresh))
    expect((await cafeRow(A.cafeId)).stripeSubscriptionId).toBe(fresh)
    expect((await loadPublishState(A.cafeId)).hasSubscription).toBe(true) // Publier hidden while we wait
  })

  it('a Draft whose subscription is canceled stays a Draft, and can try again', async () => {
    const A = await draftCafeWithCustomer('draft-cancel')
    await handleStripeEvent(subscriptionEvent('customer.subscription.created', A.customerId, 'incomplete'))
    await handleStripeEvent(subscriptionEvent('customer.subscription.updated', A.customerId, 'incomplete_expired'))
    expect((await cafeRow(A.cafeId)).status).toBe('draft')
    expect((await loadPublishState(A.cafeId)).hasSubscription).toBe(false)
  })
})

describe('loadPublishState', () => {
  it("tells a Draft from a published café, with this café's own link, and changes nothing", async () => {
    const A = await draftCafeWithCustomer('state-a')
    const B = await draftCafeWithCustomer('state-b')
    const slugA = (await cafeRow(A.cafeId)).slug
    const before = await cafeRow(A.cafeId)

    expect(await loadPublishState(A.cafeId)).toEqual({
      status: 'draft',
      cafeLink: `/${slugA}`,
      hasSubscription: false,
      subscription: null,
    })
    expect(await cafeRow(A.cafeId)).toEqual(before) // reading is read-only

    await handleStripeEvent(subscriptionEvent('customer.subscription.created', A.customerId, 'trialing'))

    expect(await loadPublishState(A.cafeId)).toEqual({
      status: 'active',
      cafeLink: `/${slugA}`,
      hasSubscription: true,
      subscription: { state: 'trial', trialEndsAt: expect.any(String) },
    })
    // 🔒 Café B is untouched and still reads as its own Draft.
    expect(await loadPublishState(B.cafeId)).toMatchObject({ status: 'draft', hasSubscription: false })
  })
})

describe('updateBilling', () => {
  it('only changes billing fields, never the settings, link or organization', async () => {
    const A = await draftCafeWithCustomer('bill-only')
    const before = await cafeRow(A.cafeId)
    await forCafe(A.cafeId).updateBilling({
      subscriptionStatus: 'trialing',
      // Forced in on purpose: the runtime allowlist must drop them.
      ...({ name: 'Piraté', slug: 'hijacked', organizationId: 'x', id: randomUUID() } as object),
    })
    const after = await cafeRow(A.cafeId)
    expect(after.subscriptionStatus).toBe('trialing')
    expect(after.name).toBe(before.name)
    expect(after.slug).toBe(before.slug)
    expect(after.organizationId).toBe(before.organizationId)
  })
})

describe('loadPublishState: the Subscription card (#7)', () => {
  /** A café with a Subscription in the given state, as the webhook would leave it. */
  async function cafeWith(label: string, values: Partial<typeof cafes.$inferInsert>) {
    const A = await draftCafeWithCustomer(label)
    await db
      .update(cafes)
      .set({ stripeSubscriptionId: `sub_test_${randomUUID()}`, ...values })
      .where(eq(cafes.id, A.cafeId))
    return A
  }

  it('a Draft, or a café without a Subscription, shows no card', async () => {
    const A = await draftCafeWithCustomer('card-none')
    expect((await loadPublishState(A.cafeId)).subscription).toBeNull()
    const waiting = await cafeWith('card-draft', { status: 'draft', subscriptionStatus: 'trialing' })
    expect((await loadPublishState(waiting.cafeId)).subscription).toBeNull() // "en confirmation" card instead
  })

  it('the Trial shows when it ends', async () => {
    const end = new Date('2027-01-04T20:07:51Z')
    const A = await cafeWith('card-trial', {
      status: 'active',
      subscriptionStatus: 'trialing',
      subscriptionPeriodEnd: end,
    })
    expect((await loadPublishState(A.cafeId)).subscription).toEqual({
      state: 'trial',
      trialEndsAt: end.toISOString(),
    })
  })

  it.each([
    ['active', 'active', 'active'],
    ['active', 'past_due', 'payment-problem'],
    ['active', null, 'active'], // just linked, details on the way
    ['suspended', 'unpaid', 'suspended'],
    ['suspended', 'canceled', 'suspended'],
  ] as const)('a %s café whose subscription is %s reads "%s"', async (status, subscriptionStatus, state) => {
    const A = await cafeWith(`card-${state}`, { status, subscriptionStatus })
    expect((await loadPublishState(A.cafeId)).subscription).toEqual({ state, trialEndsAt: null })
  })
})

describe('openBillingPortal: owner only (#7)', () => {
  let A: Awaited<ReturnType<typeof draftCafeWithCustomer>> & { slug: string }
  let ownerA: Awaited<ReturnType<typeof addUserToCafe>>
  let staffA: Awaited<ReturnType<typeof addUserToCafe>>
  let ownerB: Awaited<ReturnType<typeof addUserToCafe>>
  let slugB: string

  beforeAll(async () => {
    const created = await draftCafeWithCustomer('portal-a')
    // Café A paid: it has a Subscription to manage.
    await db
      .update(cafes)
      .set({ status: 'active', stripeSubscriptionId: `sub_test_${randomUUID()}`, subscriptionStatus: 'active' })
      .where(eq(cafes.id, created.cafeId))
    A = { ...created, slug: (await cafeRow(created.cafeId)).slug }
    const B = await createCafeFixture('portal-b')
    slugB = B.slug
    ownerA = await addUserToCafe({ cafeSlug: A.slug, email: testEmail('portal-owner-a'), role: 'owner' })
    staffA = await addUserToCafe({ cafeSlug: A.slug, email: testEmail('portal-staff-a'), role: 'staff' })
    ownerB = await addUserToCafe({ cafeSlug: slugB, email: testEmail('portal-owner-b'), role: 'owner' })
  })

  afterAll(async () => {
    const orgIds = [ownerA, ownerB].map((o) => o.organizationId).filter((id): id is string => Boolean(id))
    if (orgIds.length) await db.delete(organization).where(inArray(organization.id, orgIds))
    await deleteTestUsers()
  })

  it('🔒 staff are refused, before any call to Stripe', async () => {
    await expect(openBillingPortal(staffA.userId, null)).rejects.toSatisfy(
      (e: unknown) => e instanceof AccessError && e.code === 'FORBIDDEN',
    )
  })

  it('🔒 logged-out people are refused', async () => {
    await expect(openBillingPortal(null, null)).rejects.toSatisfy(
      (e: unknown) => e instanceof AccessError && e.code === 'UNAUTHENTICATED',
    )
  })

  it('🔒 an owner only ever opens THEIR café, even naming another organization', async () => {
    // Owner of B asking with A's organization: refused, not "B's portal for A".
    await expect(openBillingPortal(ownerB.userId, ownerA.organizationId)).rejects.toBeInstanceOf(AccessError)
  })

  it('a café that never started Checkout has nothing to manage', async () => {
    await expect(openBillingPortal(ownerB.userId, null)).rejects.toMatchObject({ code: 'NO_SUBSCRIPTION' })
  })

  it('a Draft that opened Checkout but never paid has nothing to manage either', async () => {
    // Starting Checkout gives the café a Stripe customer, but no Subscription yet.
    const draft = await draftCafeWithCustomer('portal-draft')
    const slug = (await cafeRow(draft.cafeId)).slug
    const owner = await addUserToCafe({ cafeSlug: slug, email: testEmail('portal-owner-draft'), role: 'owner' })
    try {
      await expect(openBillingPortal(owner.userId, null)).rejects.toMatchObject({ code: 'NO_SUBSCRIPTION' })
    } finally {
      if (owner.organizationId) await db.delete(organization).where(eq(organization.id, owner.organizationId))
    }
  })

  it("the owner gets through to Stripe with their café's customer (no keys in tests)", async () => {
    await expect(openBillingPortal(ownerA.userId, null)).rejects.toBeInstanceOf(BillingConfigError)
  })
})
