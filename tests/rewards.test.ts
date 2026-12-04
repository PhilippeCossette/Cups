/** Pure tests (no database): the reward engine. */
import { describe, expect, it } from 'vitest'
import {
  addStamps,
  adjustStamps,
  creditPurchase,
  DEFAULT_RULES,
  MAX_STAMPS_PER_OPERATION,
  redeemReward,
  RewardError,
  stampsForPurchase,
  type ProgramRule,
  type Progress,
  type ProgressResult,
  type RewardRules,
} from '#/server/rewards'

const coffee: ProgramRule = {
  id: 'p-coffee',
  countType: 'category',
  countRef: 'cat-coffee',
  needed: 9,
  active: true,
}
const bags: ProgramRule = {
  id: 'p-bags',
  countType: 'category',
  countRef: 'cat-bags',
  needed: 5,
  active: true,
}
const latte: ProgramRule = {
  id: 'p-latte',
  countType: 'item',
  countRef: 'item-latte',
  needed: 6,
  active: true,
}
const visits: ProgramRule = {
  id: 'p-visits',
  countType: 'any_purchase',
  countRef: null,
  needed: 8,
  active: true,
}

const at = (count: number, rewardsAvailable = 0): Progress => ({ count, rewardsAvailable })
const pileUp: RewardRules = { ...DEFAULT_RULES, maxRewardsAvailable: null }

/** The ledger invariant from rewards.ts: events always add up to the card + rewards. */
function ledgerTotal(progress: Progress, program: ProgramRule) {
  return progress.count + program.needed * progress.rewardsAvailable
}
function eventsSum(result: ProgressResult) {
  return result.events.reduce((sum, e) => sum + e.amount, 0)
}

describe('stampsForPurchase', () => {
  it('counts every unit in the category: 3 coffees = 3 stamps', () => {
    expect(
      stampsForPurchase({ lines: [{ categoryId: 'cat-coffee', quantity: 3 }] }, [coffee]),
    ).toEqual([{ programId: 'p-coffee', stamps: 3 }])
  })

  it('adds up several matching lines', () => {
    const purchase = {
      lines: [
        { categoryId: 'cat-coffee', quantity: 2 },
        { categoryId: 'cat-pastry', quantity: 4 },
        { categoryId: 'cat-coffee', quantity: 1 },
      ],
    }
    expect(stampsForPurchase(purchase, [coffee])).toEqual([{ programId: 'p-coffee', stamps: 3 }])
  })

  it('can give 1 stamp per order instead (countQuantity: false)', () => {
    const rules = { ...DEFAULT_RULES, countQuantity: false }
    expect(
      stampsForPurchase({ lines: [{ categoryId: 'cat-coffee', quantity: 3 }] }, [coffee], rules),
    ).toEqual([{ programId: 'p-coffee', stamps: 1 }])
  })

  it('matches one specific item for item programs', () => {
    const purchase = {
      lines: [
        { itemId: 'item-latte', categoryId: 'cat-coffee', quantity: 2 },
        { itemId: 'item-espresso', categoryId: 'cat-coffee', quantity: 1 },
      ],
    }
    expect(stampsForPurchase(purchase, [latte])).toEqual([{ programId: 'p-latte', stamps: 2 }])
  })

  it('gives any_purchase programs 1 stamp per visit, whatever was bought', () => {
    expect(stampsForPurchase({ lines: [{ categoryId: 'x', quantity: 7 }] }, [visits])).toEqual([
      { programId: 'p-visits', stamps: 1 },
    ])
    expect(stampsForPurchase({ lines: [] }, [visits])).toEqual([
      { programId: 'p-visits', stamps: 1 },
    ])
  })

  it('counts one purchase for several programs at once', () => {
    const purchase = {
      lines: [
        { categoryId: 'cat-coffee', quantity: 2 },
        { categoryId: 'cat-bags', quantity: 1 },
      ],
    }
    expect(stampsForPurchase(purchase, [coffee, bags, visits])).toEqual([
      { programId: 'p-coffee', stamps: 2 },
      { programId: 'p-bags', stamps: 1 },
      { programId: 'p-visits', stamps: 1 },
    ])
  })

  it('leaves out programs with nothing to count and inactive programs', () => {
    const purchase = { lines: [{ categoryId: 'cat-pastry', quantity: 2 }] }
    expect(stampsForPurchase(purchase, [coffee, bags])).toEqual([])
    expect(stampsForPurchase(purchase, [{ ...visits, active: false }])).toEqual([])
  })

  it('rounds down fractional quantities and ignores zero, negative or broken ones', () => {
    const purchase = {
      lines: [
        { categoryId: 'cat-coffee', quantity: 1.5 },
        { categoryId: 'cat-coffee', quantity: 0 },
        { categoryId: 'cat-coffee', quantity: -4 },
        { categoryId: 'cat-coffee', quantity: Number.NaN },
      ],
    }
    expect(stampsForPurchase(purchase, [coffee])).toEqual([{ programId: 'p-coffee', stamps: 1 }])
  })

  it('caps a huge order at the per-operation maximum', () => {
    const purchase = { lines: [{ categoryId: 'cat-coffee', quantity: 5000 }] }
    expect(stampsForPurchase(purchase, [coffee])[0]?.stamps).toBe(MAX_STAMPS_PER_OPERATION)
  })
})

describe('addStamps', () => {
  it('adds stamps below `needed` with no reward', () => {
    const r = addStamps(at(3), coffee, 2)
    expect(r.progress).toEqual(at(5))
    expect(r.unlocked).toBe(0)
    expect(r.events).toEqual([{ type: 'earn', amount: 2 }])
  })

  it('unlocks a reward exactly at `needed` and restarts the card', () => {
    const r = addStamps(at(8), coffee, 1)
    expect(r.progress).toEqual(at(0, 1))
    expect(r.unlocked).toBe(1)
  })

  it('carries extra stamps over to the next card: 8/9 + 3 = reward + 2/9', () => {
    const r = addStamps(at(8), coffee, 3)
    expect(r.progress).toEqual(at(2, 1))
    expect(r.credited).toBe(3)
    expect(r.notCredited).toBe(0)
    expect(r.events).toEqual([{ type: 'earn', amount: 3 }])
  })

  describe('no saving up (default: max 1 reward)', () => {
    it('one big purchase unlocks only one reward; the card fills to needed - 1', () => {
      const r = addStamps(at(0), coffee, 25)
      expect(r.progress).toEqual(at(8, 1))
      expect(r.unlocked).toBe(1)
      expect(r.credited).toBe(17) // 9 for the reward + 8 on the new card
      expect(r.notCredited).toBe(8)
      expect(r.events).toEqual([{ type: 'earn', amount: 17 }])
    })

    it('keeps filling the card while a reward is waiting', () => {
      expect(addStamps(at(2, 1), coffee, 3).progress).toEqual(at(5, 1))
    })

    it('credits nothing (and writes no event) when the card is at needed - 1 with a reward waiting', () => {
      const r = addStamps(at(8, 1), coffee, 2)
      expect(r.progress).toEqual(at(8, 1))
      expect(r.credited).toBe(0)
      expect(r.notCredited).toBe(2)
      expect(r.events).toEqual([])
    })

    it('starts earning again after the reward is used', () => {
      const used = redeemReward(at(8, 1), coffee)
      expect(addStamps(used.progress, coffee, 2).progress).toEqual(at(1, 1))
    })

    it('a program with needed = 1 behaves sensibly', () => {
      const one = { ...coffee, needed: 1 }
      const r = addStamps(at(0), one, 3)
      expect(r.progress).toEqual(at(0, 1))
      expect(r.credited).toBe(1)
      expect(r.notCredited).toBe(2)
    })
  })

  describe('saving up (maxRewardsAvailable: null)', () => {
    it('one big purchase can unlock several rewards', () => {
      const r = addStamps(at(5), bags, 12, pileUp)
      expect(r.progress).toEqual(at(2, 3))
      expect(r.unlocked).toBe(3)
      expect(r.notCredited).toBe(0)
    })
  })

  it('handles a card already over `needed` (owner lowered it) by unlocking on the next stamp', () => {
    const r = addStamps(at(12), { ...coffee, needed: 10 }, 1)
    expect(r.progress).toEqual(at(3, 1))
  })

  it.each([0, -1, 1.5, Number.NaN, MAX_STAMPS_PER_OPERATION + 1])(
    'refuses an invalid amount: %s',
    (amount) => {
      expect(() => addStamps(at(0), coffee, amount)).toThrow(RewardError)
    },
  )

  it('refuses broken progress or programs', () => {
    expect(() => addStamps(at(-1), coffee, 1)).toThrow(RewardError)
    expect(() => addStamps(at(0, -1), coffee, 1)).toThrow(RewardError)
    expect(() => addStamps(at(0), { ...coffee, needed: 0 }, 1)).toThrow(RewardError)
  })

  it('does not change the progress object it was given', () => {
    const before = at(8)
    addStamps(before, coffee, 3)
    expect(before).toEqual(at(8))
  })
})

describe('redeemReward', () => {
  it('uses one reward and records -needed in the ledger', () => {
    const r = redeemReward(at(4, 1), coffee)
    expect(r.progress).toEqual(at(4, 0))
    expect(r.events).toEqual([{ type: 'redeem', amount: -9 }])
  })

  it('refuses when there is no reward', () => {
    expect(() => redeemReward(at(8, 0), coffee)).toThrow('No reward available')
  })
})

describe('adjustStamps', () => {
  it('adds stamps like a purchase would, recorded as an adjustment', () => {
    const r = adjustStamps(at(8), coffee, 2)
    expect(r.progress).toEqual(at(1, 1))
    expect(r.events).toEqual([{ type: 'adjust', amount: 2 }])
  })

  it('removes stamps from the card', () => {
    const r = adjustStamps(at(5, 1), coffee, -2)
    expect(r.progress).toEqual(at(3, 1))
    expect(r.events).toEqual([{ type: 'adjust', amount: -2 }])
  })

  it('refuses to go below 0 (and never takes back a reward)', () => {
    expect(() => adjustStamps(at(1, 1), coffee, -2)).toThrow(RewardError)
  })

  it('refuses 0', () => {
    expect(() => adjustStamps(at(1), coffee, 0)).toThrow(RewardError)
  })
})

describe('creditPurchase', () => {
  it('updates every program the purchase counts for, starting missing ones at 0', () => {
    const purchase = {
      lines: [
        { categoryId: 'cat-coffee', quantity: 3 },
        { categoryId: 'cat-bags', quantity: 1 },
      ],
    }
    const results = creditPurchase(purchase, [coffee, bags], { 'p-coffee': at(7) })
    expect(results).toEqual([
      expect.objectContaining({ programId: 'p-coffee', progress: at(1, 1), unlocked: 1 }),
      expect.objectContaining({ programId: 'p-bags', progress: at(1, 0), unlocked: 0 }),
    ])
  })
})

describe('ledger invariant', () => {
  /** Small seeded random generator so a failure can be reproduced exactly. */
  function rng(seed: number) {
    return () => {
      seed = (seed * 1_103_515_245 + 12_345) % 2_147_483_648
      return seed / 2_147_483_648
    }
  }

  it.each([
    ['no saving up', DEFAULT_RULES],
    ['saving up', pileUp],
    ['max 3 rewards', { ...DEFAULT_RULES, maxRewardsAvailable: 3 }],
  ] as const)('events always add up to the card + rewards (%s)', (_label, rules) => {
    const random = rng(42)
    for (const program of [coffee, bags, { ...coffee, needed: 1 }]) {
      let progress = at(0)
      let ledger = 0

      for (let step = 0; step < 2000; step++) {
        const roll = random()
        let r: ProgressResult | undefined
        try {
          if (roll < 0.6) r = addStamps(progress, program, 1 + Math.floor(random() * 12), rules)
          else if (roll < 0.8) r = redeemReward(progress, program)
          else r = adjustStamps(progress, program, Math.floor(random() * 11) - 5 || 1, rules)
        } catch (error) {
          expect(error).toBeInstanceOf(RewardError) // refused, nothing changed
          continue
        }

        ledger += eventsSum(r)
        progress = r.progress
        for (const e of r.events) expect(e.amount).not.toBe(0) // DB check: amount <> 0

        expect(ledger).toBe(ledgerTotal(progress, program))
        expect(progress.count).toBeGreaterThanOrEqual(0)
        expect(progress.count).toBeLessThan(program.needed)
        if (rules.maxRewardsAvailable !== null) {
          expect(progress.rewardsAvailable).toBeLessThanOrEqual(rules.maxRewardsAvailable)
        }
      }
    }
  })
})
