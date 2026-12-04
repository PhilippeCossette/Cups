/**
 * 🔒 TENANT ISOLATION
 * Proves café A can never read, change, delete, or link to café B's rows,
 * for every tenant table. If you add a tenant table, add it to `tenantTables`
 * (src/server/db/tenant.ts) AND to `cases` below; the "coverage" test fails otherwise.
 */
import { randomUUID } from 'node:crypto'
import { eq, getTableColumns, getTableName, is, sql, type SQL } from 'drizzle-orm'
import { PgTable } from 'drizzle-orm/pg-core'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { closeDb, db } from '#/server/db/index'
import * as schema from '#/server/db/schema'
import { memberProgress, members, rewardPrograms, stampEvents } from '#/server/db/schema'
import { forCafe, TenantError, tenantTables, type TenantTable } from '#/server/db/tenant'
import {
  createCafeFixture,
  deleteCreatedCafes,
  expectPgError,
  one,
  randomPhone,
  type CafeFixture,
} from './helpers'

let A: CafeFixture
let B: CafeFixture

beforeAll(async () => {
  A = await createCafeFixture('a')
  B = await createCafeFixture('b')
})

afterAll(async () => {
  await deleteCreatedCafes()
  await closeDb()
})

/* ───────────── One case per tenant table ───────────── */

type Row = { id: string; cafeId: string } & Record<string, unknown>

type Case = {
  name: string
  table: TenantTable
  /** The row this table holds for a fixture café. */
  rowId: (f: CafeFixture) => string
  /** A harmless change, used to try to modify the other café's row. */
  change: Record<string, unknown>
  /** Values for a brand-new valid row in café `f` (without cafeId). */
  newRow: (f: CafeFixture) => Promise<Record<string, unknown>>
}

const cases: Case[] = [
  {
    name: 'members',
    table: members,
    rowId: (f) => f.memberId,
    change: { name: 'Changed' },
    newRow: async () => ({ phone: randomPhone() }),
  },
  {
    name: 'reward_programs',
    table: rewardPrograms,
    rowId: (f) => f.programId,
    change: { name: 'Changed' },
    newRow: async () => ({ name: 'Sacs', needed: 5, reward: '1 sac gratuit' }),
  },
  {
    name: 'member_progress',
    table: memberProgress,
    rowId: (f) => f.progressId,
    change: { count: 99 },
    // (member, program) is unique, so make a fresh member for the new progress row.
    newRow: async (f) => {
      const member = one(await forCafe(f.cafeId).insert(members, { phone: randomPhone() }))
      return { memberId: member.id, programId: f.programId }
    },
  },
  {
    name: 'stamp_events',
    table: stampEvents,
    rowId: (f) => f.eventId,
    change: { note: 'Changed' },
    newRow: async (f) => ({
      memberId: f.memberId,
      programId: f.programId,
      type: 'adjust',
      amount: 2,
      source: 'staff',
    }),
  },
]

// Small typed wrappers: each case mixes tables, so we loosen the types here only.
const select = (cafeId: string, t: TenantTable, where?: SQL) =>
  forCafe(cafeId).select(t, { where }) as Promise<Row[]>
const byId = (t: TenantTable, id: string) => eq(t.id, id)

describe('coverage', () => {
  it('every table with a cafe_id column is a tenant table and has an isolation case', () => {
    const tablesWithCafeId = (Object.values(schema) as unknown[])
      .filter((value): value is PgTable => is(value, PgTable))
      .filter((table) => 'cafeId' in getTableColumns(table))
      .map((table) => getTableName(table))
      .sort()

    expect(tenantTables.map((t) => getTableName(t)).sort()).toEqual(tablesWithCafeId)
    expect(cases.map((c) => getTableName(c.table)).sort()).toEqual(tablesWithCafeId)
  })
})

describe.each(cases)('$name', (c) => {
  it('select only returns rows of the current café', async () => {
    const rows = await select(A.cafeId, c.table)
    expect(rows.length).toBeGreaterThan(0)
    expect(rows.every((r) => r.cafeId === A.cafeId)).toBe(true)
    expect(rows.map((r) => r.id)).toContain(c.rowId(A))
    expect(rows.map((r) => r.id)).not.toContain(c.rowId(B))
  })

  it("can't read the other café's row, even by its id", async () => {
    const rows = await select(A.cafeId, c.table, byId(c.table, c.rowId(B)))
    expect(rows).toEqual([])
  })

  it("an OR in the caller's where can't escape the café filter", async () => {
    const rows = await select(A.cafeId, c.table, sql`true OR true`)
    expect(rows.length).toBeGreaterThan(0)
    expect(rows.every((r) => r.cafeId === A.cafeId)).toBe(true)
  })

  it("can't update the other café's row", async () => {
    const before = one(await select(B.cafeId, c.table, byId(c.table, c.rowId(B))))
    const updated = await forCafe(A.cafeId).update(
      c.table,
      c.change as never,
      byId(c.table, c.rowId(B)),
    )
    expect(updated).toEqual([])

    const after = one(await select(B.cafeId, c.table, byId(c.table, c.rowId(B))))
    expect(after).toEqual(before)
  })

  it("can't delete the other café's row", async () => {
    const deleted = await forCafe(A.cafeId).delete(c.table, byId(c.table, c.rowId(B)))
    expect(deleted).toEqual([])
    expect(await select(B.cafeId, c.table, byId(c.table, c.rowId(B)))).toHaveLength(1)
  })

  it("insert ignores a cafeId smuggled in by the caller", async () => {
    const values = { ...(await c.newRow(A)), cafeId: B.cafeId }
    const inserted = one((await forCafe(A.cafeId).insert(c.table, values as never)) as Row[])
    expect(inserted.cafeId).toBe(A.cafeId)

    expect(await select(B.cafeId, c.table, byId(c.table, inserted.id))).toEqual([])
  })

  it("update can't move a row to another café", async () => {
    const values = { ...c.change, cafeId: B.cafeId }
    const updated = one(
      (await forCafe(A.cafeId).update(
        c.table,
        values as never,
        byId(c.table, c.rowId(A)),
      )) as Row[],
    )
    expect(updated.cafeId).toBe(A.cafeId)
    expect(await select(B.cafeId, c.table, byId(c.table, c.rowId(A)))).toEqual([])
  })
})

/* ───────────── Second lock: the database itself ───────────── */

describe('composite foreign keys (database-level lock)', () => {
  it.each([
    ['member_progress', memberProgress],
    ['stamp_events', stampEvents],
  ] as const)("%s: café A can't link café B's member", async (_name, table) => {
    const values =
      table === memberProgress
        ? { memberId: B.memberId, programId: A.programId }
        : { memberId: B.memberId, programId: A.programId, type: 'earn', amount: 1, source: 'staff' }
    await expectPgError(forCafe(A.cafeId).insert(table, values as never), '23503')
  })

  it.each([
    ['member_progress', memberProgress],
    ['stamp_events', stampEvents],
  ] as const)("%s: café A can't link café B's program", async (_name, table) => {
    const member = one(await forCafe(A.cafeId).insert(members, { phone: randomPhone() }))
    const values =
      table === memberProgress
        ? { memberId: member.id, programId: B.programId }
        : { memberId: member.id, programId: B.programId, type: 'earn', amount: 1, source: 'staff' }
    await expectPgError(forCafe(A.cafeId).insert(table, values as never), '23503')
  })

  it('blocks a cross-café link even when the raw db client is used (bypassing forCafe)', async () => {
    await expectPgError(
      db.insert(memberProgress).values({
        cafeId: A.cafeId,
        memberId: B.memberId,
        programId: A.programId,
      }),
      '23503',
    )
  })
})

/* ───────────── forCafe itself ───────────── */

describe('forCafe()', () => {
  it.each(['', 'not-a-uuid', undefined, null, "' OR 1=1 --"])(
    'refuses an invalid café id: %j',
    (bad) => {
      expect(() => forCafe(bad as never)).toThrow(TenantError)
    },
  )

  it('getCafe() returns only its own café', async () => {
    expect((await forCafe(A.cafeId).getCafe())?.id).toBe(A.cafeId)
    expect(await forCafe(randomUUID()).getCafe()).toBeUndefined()
  })

  it('stays locked to the café inside a transaction', async () => {
    const rows = await forCafe(A.cafeId).transaction((tx) => tx.select(members))
    expect(rows.length).toBeGreaterThan(0)
    expect(rows.every((r) => r.cafeId === A.cafeId)).toBe(true)
  })

  it('rolls back everything when a transaction fails', async () => {
    const phone = randomPhone()
    await expect(
      forCafe(A.cafeId).transaction(async (tx) => {
        await tx.insert(members, { phone })
        throw new Error('boom')
      }),
    ).rejects.toThrow('boom')
    expect(await forCafe(A.cafeId).select(members, { where: eq(members.phone, phone) })).toEqual([])
  })
})

/* ───────────── Webhook idempotency guard (schema level) ───────────── */

describe('stamp_events payment uniqueness', () => {
  it('the same Square payment can only earn once per program, per café', async () => {
    const paymentId = `test-payment-${randomUUID()}`
    const earn = {
      memberId: A.memberId,
      programId: A.programId,
      type: 'earn' as const,
      amount: 1,
      source: 'square' as const,
      squarePaymentId: paymentId,
    }
    await forCafe(A.cafeId).insert(stampEvents, earn)
    await expectPgError(forCafe(A.cafeId).insert(stampEvents, earn), '23505')

    // Another café using the same payment id string is unaffected.
    await forCafe(B.cafeId).insert(stampEvents, {
      ...earn,
      memberId: B.memberId,
      programId: B.programId,
    })
  })
})
