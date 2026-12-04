/**
 * Reward engine: pure functions, no database, no Square, no UI.
 *
 * It answers three questions:
 *   1. How many stamps does this purchase earn, for each program?   → stampsForPurchase
 *   2. What happens to a member's card when stamps are added?       → addStamps / adjustStamps
 *   3. What happens when a reward is used?                          → redeemReward
 *
 * Every function returns the NEW progress plus the stamp_events rows to write.
 * The caller (staff page, Square webhook) saves both in ONE transaction through forCafe().
 * Nothing here knows which café it is working for: it only sees programs and numbers.
 *
 * Ledger rule (matches the schema comment on stamp_events.amount):
 *   earn / adjust → amount = stamps actually credited (+) or removed (-)
 *   redeem        → amount = -needed (the stamps the reward "cost")
 * So for every member and program, at any time:
 *   sum(stamp_events.amount) === count + needed × rewardsAvailable
 * (as long as the program's `needed` has not been changed since).
 */

export type CountType = 'any_purchase' | 'category' | 'item'

/** The parts of a reward_programs row the engine needs. */
export type ProgramRule = {
  id: string
  countType: CountType
  /** Square category or item id. Null for any_purchase. */
  countRef: string | null
  needed: number
  active: boolean
}

/** The parts of a member_progress row the engine needs. */
export type Progress = {
  count: number
  rewardsAvailable: number
}

/**
 * A purchase in OUR shape, not Square's. In Phase 3 a small adapter turns a Square
 * payment/order into this, so the engine never depends on Square.
 */
export type PurchaseLine = {
  categoryId?: string | null
  itemId?: string | null
  quantity: number
}
export type Purchase = { lines: PurchaseLine[] }

/**
 * How the café wants counting to work. Today these are code defaults; later they
 * become part of the café's settings in the dashboard (no engine change needed).
 */
export type RewardRules = {
  /** true: 3 coffees in one order = 3 stamps. false: 1 stamp per order that has a coffee. */
  countQuantity: boolean
  /**
   * How many rewards a member can hold at once. null = no limit (rewards pile up).
   * When the limit is reached, the card fills up to `needed - 1` and further stamps are
   * not credited until the reward is used ("no saving up").
   */
  maxRewardsAvailable: number | null
}

export const DEFAULT_RULES: RewardRules = {
  countQuantity: true,
  maxRewardsAvailable: 1,
}

/** A stamp_events row to write, minus who/where (member, café, source: the caller adds those). */
export type StampChange = {
  type: 'earn' | 'redeem' | 'adjust'
  amount: number
}

export type ProgressResult = {
  progress: Progress
  /** Rows to insert into stamp_events. Empty when nothing changed (amount can't be 0). */
  events: StampChange[]
  /** Stamps that went onto the card. */
  credited: number
  /** Stamps refused because the member already holds the max number of rewards. */
  notCredited: number
  /** Rewards unlocked by this operation. */
  unlocked: number
}

/** A business-rule error (e.g. redeeming with no reward). Safe to show to staff. */
export class RewardError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'RewardError'
  }
}

/** Upper bound for one operation: protects against typos like "1000" stamps. */
export const MAX_STAMPS_PER_OPERATION = 100

/* ───────────── 1. Counting a purchase ───────────── */

/**
 * How many whole units a line counts for. Square quantities are strings like "2" or
 * "1.5" (sold by weight): we round down, and ignore anything that isn't a positive number.
 */
function unitsOf(line: PurchaseLine): number {
  const q = Math.floor(line.quantity)
  return Number.isFinite(q) && q > 0 ? q : 0
}

function lineMatches(program: ProgramRule, line: PurchaseLine): boolean {
  if (program.countRef === null) return false
  if (program.countType === 'category') return line.categoryId === program.countRef
  if (program.countType === 'item') return line.itemId === program.countRef
  return false
}

/**
 * Stamps earned by one purchase, per program. Programs that earn nothing (or are
 * inactive) are left out. One purchase can count for several programs at once.
 */
export function stampsForPurchase(
  purchase: Purchase,
  programs: ProgramRule[],
  rules: RewardRules = DEFAULT_RULES,
): { programId: string; stamps: number }[] {
  const result: { programId: string; stamps: number }[] = []

  for (const program of programs) {
    if (!program.active) continue

    let stamps: number
    if (program.countType === 'any_purchase') {
      stamps = 1 // one visit = one stamp, whatever was bought
    } else {
      const units = purchase.lines
        .filter((line) => lineMatches(program, line))
        .reduce((sum, line) => sum + unitsOf(line), 0)
      stamps = rules.countQuantity ? units : Math.min(units, 1)
    }

    if (stamps > 0) {
      result.push({ programId: program.id, stamps: Math.min(stamps, MAX_STAMPS_PER_OPERATION) })
    }
  }

  return result
}

/* ───────────── 2. Adding / removing stamps ───────────── */

function assertValidProgress(progress: Progress, program: ProgramRule) {
  if (!Number.isInteger(program.needed) || program.needed < 1) {
    throw new RewardError(`Program ${program.id}: "needed" must be a positive whole number`)
  }
  if (!Number.isInteger(progress.count) || progress.count < 0) {
    throw new RewardError('Invalid progress: count must be a whole number ≥ 0')
  }
  if (!Number.isInteger(progress.rewardsAvailable) || progress.rewardsAvailable < 0) {
    throw new RewardError('Invalid progress: rewardsAvailable must be a whole number ≥ 0')
  }
}

function assertValidAmount(amount: number) {
  if (!Number.isInteger(amount) || amount < 1 || amount > MAX_STAMPS_PER_OPERATION) {
    throw new RewardError(`Stamp amount must be a whole number from 1 to ${MAX_STAMPS_PER_OPERATION}`)
  }
}

function atRewardLimit(rewardsAvailable: number, rules: RewardRules) {
  return rules.maxRewardsAvailable !== null && rewardsAvailable >= rules.maxRewardsAvailable
}

/**
 * Puts stamps on the card one at a time. Doing it stamp by stamp (instead of with a
 * clever formula) keeps the rules obvious: unlock at `needed`, carry the rest over,
 * and stop just short of a full card when the member can't hold another reward.
 */
function applyStamps(progress: Progress, program: ProgramRule, amount: number, rules: RewardRules) {
  let { count, rewardsAvailable } = progress
  let credited = 0
  let notCredited = 0
  let unlocked = 0

  for (let i = 0; i < amount; i++) {
    // Card is one stamp from full and the member can't hold another reward: refuse.
    if (atRewardLimit(rewardsAvailable, rules) && count >= program.needed - 1) {
      notCredited++
      continue
    }
    count++
    credited++
    // `while`, not `if`: if the owner lowered `needed`, an old card may be over it.
    while (count >= program.needed && !atRewardLimit(rewardsAvailable, rules)) {
      count -= program.needed
      rewardsAvailable++
      unlocked++
    }
  }

  return { progress: { count, rewardsAvailable }, credited, notCredited, unlocked }
}

/** Stamps earned (purchase, QR link, staff scan). */
export function addStamps(
  progress: Progress,
  program: ProgramRule,
  amount: number,
  rules: RewardRules = DEFAULT_RULES,
): ProgressResult {
  assertValidProgress(progress, program)
  assertValidAmount(amount)

  const r = applyStamps(progress, program, amount, rules)
  return {
    ...r,
    events: r.credited > 0 ? [{ type: 'earn', amount: r.credited }] : [],
  }
}

/**
 * Staff correction, positive or negative. A negative correction only removes stamps
 * from the card; it never takes back a reward already unlocked (redeem it instead).
 */
export function adjustStamps(
  progress: Progress,
  program: ProgramRule,
  delta: number,
  rules: RewardRules = DEFAULT_RULES,
): ProgressResult {
  assertValidProgress(progress, program)
  if (delta === 0) throw new RewardError('An adjustment cannot be 0')
  assertValidAmount(Math.abs(delta))

  if (delta < 0) {
    if (-delta > progress.count) {
      throw new RewardError(
        `Cannot remove ${-delta} stamps: the card only has ${progress.count}`,
      )
    }
    return {
      progress: { count: progress.count + delta, rewardsAvailable: progress.rewardsAvailable },
      events: [{ type: 'adjust', amount: delta }],
      credited: delta,
      notCredited: 0,
      unlocked: 0,
    }
  }

  const r = applyStamps(progress, program, delta, rules)
  return {
    ...r,
    events: r.credited > 0 ? [{ type: 'adjust', amount: r.credited }] : [],
  }
}

/* ───────────── 3. Using a reward ───────────── */

/** Uses one available reward. The ledger records it as -needed stamps. */
export function redeemReward(progress: Progress, program: ProgramRule): ProgressResult {
  assertValidProgress(progress, program)
  if (progress.rewardsAvailable < 1) {
    throw new RewardError('No reward available to redeem')
  }
  return {
    progress: { count: progress.count, rewardsAvailable: progress.rewardsAvailable - 1 },
    events: [{ type: 'redeem', amount: -program.needed }],
    credited: 0,
    notCredited: 0,
    unlocked: 0,
  }
}

/* ───────────── Putting it together for one purchase ───────────── */

/**
 * Everything one purchase does to one member: for each program that earns stamps,
 * the new progress and the events to write. `progressByProgram` holds the member's
 * current progress; a program with no row yet starts at 0/0.
 */
export function creditPurchase(
  purchase: Purchase,
  programs: ProgramRule[],
  progressByProgram: Record<string, Progress>,
  rules: RewardRules = DEFAULT_RULES,
): ({ programId: string } & ProgressResult)[] {
  return stampsForPurchase(purchase, programs, rules).map(({ programId, stamps }) => {
    const program = programs.find((p) => p.id === programId)! // came from this same list
    const current = progressByProgram[programId] ?? { count: 0, rewardsAvailable: 0 }
    return { programId, ...addStamps(current, program, stamps, rules) }
  })
}
