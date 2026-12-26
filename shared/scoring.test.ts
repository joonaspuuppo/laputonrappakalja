import { describe, expect, it } from "vitest"
import { describeReason, scoreCancelledRound, scoreRound, type ScoreEntry, type ScoringExplanation } from "./scoring"

const players = ["H", "A", "B", "C", "D"]

const points = (entries: ScoreEntry[]) => Object.fromEntries(entries.map((e) => [e.playerId, e.points]))

const correct: ScoringExplanation = { id: "correct", kind: "correct", authorId: "H" }
const fake = (author: string): ScoringExplanation => ({ id: `e-${author}`, kind: "player", authorId: author })

describe("scoreRound: worked examples from docs/SPEC.md", () => {
  it("1: nobody wrote the correct answer, two guess it", () => {
    const result = scoreRound({
      hamyId: "H",
      playerIds: players,
      explanations: [correct, fake("A"), fake("B"), fake("C"), fake("D")],
      correctWriterIds: [],
      guesses: { A: "correct", B: "correct", C: "e-A", D: "e-C" },
    })
    expect(points(result)).toEqual({ H: 0, A: 2, B: 1, C: 1, D: 0 })
  })

  it("2: A wrote an almost-correct answer and sits out", () => {
    const result = scoreRound({
      hamyId: "H",
      playerIds: players,
      explanations: [correct, fake("B"), fake("C"), fake("D")],
      correctWriterIds: ["A"],
      guesses: { B: "e-C", C: "e-D", D: "e-C" },
    })
    expect(points(result)).toEqual({ H: 0, A: 2, B: 0, C: 2, D: 1 })
  })

  it("3: nobody wrote or guessed the correct answer", () => {
    const result = scoreRound({
      hamyId: "H",
      playerIds: players,
      explanations: [correct, fake("A"), fake("B"), fake("C"), fake("D")],
      correctWriterIds: [],
      guesses: { A: "e-B", B: "e-A", C: "e-B", D: "e-B" },
    })
    expect(points(result)).toEqual({ H: 2, A: 1, B: 3, C: 0, D: 0 })
  })

  it("4: picking your own explanation earns nothing", () => {
    const result = scoreRound({
      hamyId: "H",
      playerIds: players,
      explanations: [correct, fake("A"), fake("B"), fake("C"), fake("D")],
      correctWriterIds: [],
      guesses: { A: "e-A", B: "e-A", C: "e-A", D: "e-A" },
    })
    expect(points(result)).toEqual({ H: 2, A: 3, B: 0, C: 0, D: 0 })
  })

  it("5: two correct writers cancel the round with 2 points each", () => {
    expect(points(scoreCancelledRound(players, ["A", "C"]))).toEqual({ H: 0, A: 2, B: 0, C: 2, D: 0 })
  })
})

describe("scoreRound: settings and adjustments", () => {
  it("gives the hämy a point per pick of the hämy's own fake", () => {
    const result = scoreRound({
      hamyId: "H",
      playerIds: players,
      explanations: [correct, { id: "hf", kind: "hamyFake", authorId: "H" }, fake("A"), fake("B")],
      correctWriterIds: [],
      guesses: { A: "hf", B: "hf", C: "correct", D: "e-A" },
    })
    expect(points(result)).toEqual({ H: 2, A: 1, B: 0, C: 1, D: 0 })
  })

  it("adds the funniest vote and manual adjustments", () => {
    const result = scoreRound({
      hamyId: "H",
      playerIds: players,
      explanations: [correct, fake("A"), fake("B")],
      correctWriterIds: [],
      guesses: { A: "correct" },
      funniestExplanationIds: ["e-A", "e-B", "correct"],
      adjustments: { C: 1, D: -1, A: 0 },
    })
    expect(points(result)).toEqual({ H: 0, A: 2, B: 1, C: 1, D: -1 })
  })

  it("ignores guesses by the hämy, correct writers and unknown explanations", () => {
    const result = scoreRound({
      hamyId: "H",
      playerIds: players,
      explanations: [correct, fake("B")],
      correctWriterIds: ["A"],
      guesses: { H: "correct", A: "e-B", B: "nonexistent" },
    })
    expect(points(result)).toEqual({ H: 0, A: 2, B: 0, C: 0, D: 0 })
  })

  it("records reasons", () => {
    const [h, a] = scoreRound({
      hamyId: "H",
      playerIds: ["H", "A", "B", "C"],
      explanations: [correct, fake("A")],
      correctWriterIds: [],
      guesses: { B: "e-A", C: "e-A" },
    })
    expect(h.reasons).toEqual([{ type: "hamyBonus" }])
    expect(a.reasons).toEqual([{ type: "fooled", count: 2, guesserIds: ["B", "C"] }])
  })

  it("names the fooled players", () => {
    const name = (id: string) => ({ A: "Aino", B: "Bertta", C: "Eero" })[id] ?? id
    const fooled = (ids: string[]) => describeReason({ type: "fooled", count: ids.length, guesserIds: ids }, name)
    expect(fooled(["A"])).toBe("Aino uskoi selitykseen +1")
    expect(fooled(["A", "B"])).toBe("Aino ja Bertta uskoivat selitykseen +2")
    expect(fooled(["A", "B", "C"])).toBe("Aino, Bertta ja Eero uskoivat selitykseen +3")
  })
})
