// Scoring rules for one round, as a pure function. See docs/SPEC.md, "Scoring rules".

export type ExplanationKind = "correct" | "player" | "hamyFake"

export interface ScoringExplanation {
  id: string
  kind: ExplanationKind
  /** Player who wrote it. For the correct explanation this is the hämy. */
  authorId: string
}

export type Reason =
  | { type: "wroteCorrect" }
  | { type: "guessedCorrect" }
  | { type: "fooled"; count: number; guesserIds: string[] }
  | { type: "hamyBonus" }
  | { type: "funniest" }
  | { type: "adjustment"; amount: number }

export interface ScoreEntry {
  playerId: string
  points: number
  reasons: Reason[]
}

export interface RoundScoreInput {
  hamyId: string
  /** Players who should appear in the result even with 0 points, in display order. */
  playerIds: string[]
  /** The explanations that were read aloud (correct writers' explanations excluded). */
  explanations: ScoringExplanation[]
  /** Players whose own explanation was marked correct or almost correct. */
  correctWriterIds: string[]
  /** guesser id -> explanation id */
  guesses: Record<string, string>
  funniestExplanationIds?: string[]
  /** Manual adjustments by the hämy, player id -> points (may be negative). */
  adjustments?: Record<string, number>
}

class Tally {
  private entries = new Map<string, ScoreEntry>()

  constructor(playerIds: string[]) {
    for (const id of playerIds) this.entry(id)
  }

  private entry(id: string): ScoreEntry {
    let e = this.entries.get(id)
    if (!e) {
      e = { playerId: id, points: 0, reasons: [] }
      this.entries.set(id, e)
    }
    return e
  }

  add(id: string, points: number, reason: Reason) {
    const e = this.entry(id)
    e.points += points
    e.reasons.push(reason)
  }

  result(): ScoreEntry[] {
    return [...this.entries.values()]
  }
}

export function scoreRound(input: RoundScoreInput): ScoreEntry[] {
  const tally = new Tally(input.playerIds)
  const correctWriters = new Set(input.correctWriterIds)
  const byId = new Map(input.explanations.map((e) => [e.id, e]))

  for (const id of input.correctWriterIds) tally.add(id, 2, { type: "wroteCorrect" })

  let anyCorrectGuess = false
  const fooled = new Map<string, string[]>()
  for (const [guesserId, explanationId] of Object.entries(input.guesses)) {
    if (guesserId === input.hamyId || correctWriters.has(guesserId)) continue
    const explanation = byId.get(explanationId)
    if (!explanation) continue
    if (explanation.kind === "correct") {
      anyCorrectGuess = true
      tally.add(guesserId, 1, { type: "guessedCorrect" })
    } else if (explanation.authorId !== guesserId) {
      // Picking your own explanation is allowed as a bluff but earns nothing.
      fooled.set(explanation.authorId, [...(fooled.get(explanation.authorId) ?? []), guesserId])
    }
  }
  for (const [authorId, guesserIds] of fooled) {
    tally.add(authorId, guesserIds.length, { type: "fooled", count: guesserIds.length, guesserIds })
  }

  if (correctWriters.size === 0 && !anyCorrectGuess) {
    tally.add(input.hamyId, 2, { type: "hamyBonus" })
  }

  for (const id of input.funniestExplanationIds ?? []) {
    const explanation = byId.get(id)
    if (explanation && explanation.kind !== "correct") {
      tally.add(explanation.authorId, 1, { type: "funniest" })
    }
  }

  for (const [playerId, amount] of Object.entries(input.adjustments ?? {})) {
    if (amount !== 0) tally.add(playerId, amount, { type: "adjustment", amount })
  }

  return tally.result()
}

/** A round cancelled before reading: only correct writers score, 2 points each. */
export function scoreCancelledRound(playerIds: string[], correctWriterIds: string[]): ScoreEntry[] {
  const tally = new Tally(playerIds)
  for (const id of correctWriterIds) tally.add(id, 2, { type: "wroteCorrect" })
  return tally.result()
}

/** "A", "A ja B", "A, B ja C" */
function listNames(names: string[]): string {
  return names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} ja ${names[names.length - 1]}`
}

/** Finnish description of a reason, for result summaries. `name` turns a player id into a display name. */
export function describeReason(reason: Reason, name: (playerId: string) => string): string {
  switch (reason.type) {
    case "wroteCorrect":
      return "oikea vastaus lapulla +2"
    case "guessedCorrect":
      return "arvasi oikein +1"
    case "fooled":
      return `${listNames(reason.guesserIds.map(name))} ${reason.count === 1 ? "uskoi" : "uskoivat"} selitykseen +${reason.count}`
    case "hamyBonus":
      return "kukaan ei arvannut oikein +2"
    case "funniest":
      return "hauskin selitys +1"
    case "adjustment":
      return `hämyn korjaus ${reason.amount > 0 ? "+" : "−"}${Math.abs(reason.amount)}`
  }
}
