import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { DEFAULT_SETTINGS, type RoomSettings } from "../shared/protocol"
import { AWAY_AFTER_MS, GameError, Room } from "./room"

function setup(names: string[], settings: Partial<RoomSettings> = {}) {
  const room = new Room("TESTI", { ...DEFAULT_SETTINGS, ...settings })
  const ids: Record<string, string> = {}
  for (const name of names) {
    const { playerId } = room.join(name)
    room.connect(playerId)
    ids[name] = playerId
  }
  return { room, ids }
}

/** Plays writing -> checking with the given submissions. */
function writeRound(room: Room, hamy: string, submissions: Record<string, string>, hamyFakeText = "") {
  room.apply(hamy, { type: "startRound" })
  for (const [id, text] of Object.entries(submissions)) room.apply(id, { type: "submit", text })
  room.apply(hamy, { type: "submitHamy", correctText: "oikea", hamyFakeText })
  room.apply(hamy, { type: "closeSubmissions" })
}

const explanationBy = (room: Room, hamy: string, authorId: string, kind = "player") =>
  room.view(hamy).hamy!.explanations.find((e) => e.authorId === authorId && e.kind === kind)!.id

describe("Room", () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it("plays a full scored round and rotates the hämy", () => {
    const { room, ids } = setup(["Hanna", "Aino", "Bertta"])
    const { Hanna: h, Aino: a, Bertta: b } = ids
    expect(room.view(a).hamyId).toBe(h)

    writeRound(room, h, { [a]: "A:n selitys", [b]: "B:n selitys" })
    expect(room.view(h).phase).toBe("checking")
    expect(room.view(h).hamy!.explanations).toHaveLength(3)
    // Explainers never receive explanation contents.
    expect(room.view(a).hamy).toBeNull()

    room.apply(h, { type: "startReading" })
    room.apply(h, { type: "startGuessing" })
    const correctId = explanationBy(room, h, h, "correct")
    room.apply(h, { type: "setGuess", playerId: a, explanationId: explanationBy(room, h, b) })
    room.apply(h, { type: "setGuess", playerId: b, explanationId: correctId })
    room.apply(h, { type: "startScoring" })
    room.apply(h, { type: "adjust", playerId: a, delta: 1 })
    room.apply(h, { type: "confirmScores" })

    const view = room.view(a)
    const score = (id: string) => view.players.find((p) => p.id === id)!.score
    expect([score(h), score(a), score(b)]).toEqual([0, 1, 2])
    expect(view.phase).toBe("idle")
    expect(view.hamyId).toBe(a)
    expect(view.lastResult?.entries).toHaveLength(3)
  })

  it("excludes a correct writer from reading and guessing", () => {
    const { room, ids } = setup(["H", "A", "B"])
    writeRound(room, ids.H, { [ids.A]: "melkein oikein", [ids.B]: "huijaus" })
    room.apply(ids.H, { type: "toggleCorrect", explanationId: explanationBy(room, ids.H, ids.A) })
    room.apply(ids.H, { type: "startReading" })
    const hv = room.view(ids.H).hamy!
    expect(hv.explanations.map((e) => e.authorId)).not.toContain(ids.A)
    expect(hv.guesserIds).toEqual([ids.B])
    expect(room.view(ids.A).iAmCorrectWriter).toBe(true)
  })

  it("cancels a round with two correct writers, keeping the hämy", () => {
    const { room, ids } = setup(["H", "A", "B"])
    writeRound(room, ids.H, { [ids.A]: "oikein", [ids.B]: "myös oikein" })
    room.apply(ids.H, { type: "toggleCorrect", explanationId: explanationBy(room, ids.H, ids.A) })
    expect(() => room.apply(ids.H, { type: "cancelRound", reason: "multipleCorrect" })).toThrow(GameError)
    room.apply(ids.H, { type: "toggleCorrect", explanationId: explanationBy(room, ids.H, ids.B) })
    expect(() => room.apply(ids.H, { type: "startReading" })).toThrow(GameError)
    room.apply(ids.H, { type: "cancelRound", reason: "multipleCorrect" })
    const v = room.view(ids.H)
    expect(v.phase).toBe("writing")
    expect(v.hamyId).toBe(ids.H)
    expect(v.players.map((p) => p.score)).toEqual([0, 2, 2])
    expect(v.lastResult?.cancelled).toBe(true)
  })

  it("lets the hämy share the word with everyone before the correct explanation", () => {
    const { room, ids } = setup(["H", "A", "B"])
    room.apply(ids.H, { type: "startRound" })
    expect(room.view(ids.A).word).toBeNull()
    expect(() => room.apply(ids.A, { type: "setWord", word: "rappakalja" })).toThrow(GameError)
    room.apply(ids.H, { type: "setWord", word: "  rappakalja " })
    expect(room.view(ids.A).word).toBe("rappakalja")
    expect(room.view(ids.B).word).toBe("rappakalja")
    room.apply(ids.H, { type: "setWord", word: "" })
    expect(room.view(ids.A).word).toBeNull()
    room.apply(ids.H, { type: "setWord", word: "laputon" })
    room.apply(ids.H, { type: "reroll" })
    expect(room.view(ids.A).word).toBeNull()
  })

  it("requires the hämy to save the correct explanation before closing, and allows editing it", () => {
    const { room, ids } = setup(["H", "A"])
    room.apply(ids.H, { type: "startRound" })
    expect(() => room.apply(ids.H, { type: "closeSubmissions" })).toThrow(GameError)
    expect(() => room.apply(ids.A, { type: "submitHamy", correctText: "x", hamyFakeText: "" })).toThrow(GameError)
    room.apply(ids.H, { type: "submitHamy", correctText: "eka", hamyFakeText: "ignored without setting" })
    room.apply(ids.H, { type: "submitHamy", correctText: "toka", hamyFakeText: "" })
    expect(room.view(ids.H).hamy!.correctText).toBe("toka")
    expect(room.view(ids.H).hamy!.hamyFakeText).toBeNull()
    // Explainers never see it.
    expect(room.view(ids.A).hamy).toBeNull()
    room.apply(ids.H, { type: "closeSubmissions" })
    expect(room.view(ids.H).hamy!.explanations.find((e) => e.kind === "correct")!.text).toBe("toka")
  })

  it("suggests a word to the hämy only, without sharing or saving it, when the word list is on", () => {
    const { room, ids } = setup(["H", "A"], { wordList: true })
    room.apply(ids.H, { type: "startRound" })
    const v = room.view(ids.H)
    const first = v.hamy!.suggestion!
    expect(first.word).toBeTruthy()
    expect(first.explanation).toBeTruthy()
    expect(v.word).toBeNull()
    expect(v.hamy!.correctText).toBeNull()
    expect(JSON.stringify(room.view(ids.A))).not.toContain(first.explanation)
    expect(() => room.apply(ids.H, { type: "closeSubmissions" })).toThrow(GameError)

    // The word can be shared but not changed; the explanation can be edited.
    expect(() => room.apply(ids.H, { type: "setWord", word: "oma sana" })).toThrow(GameError)
    room.apply(ids.H, { type: "setWord", word: first.word })
    expect(room.view(ids.A).word).toBe(first.word)
    room.apply(ids.H, { type: "submitHamy", correctText: "muokattu", hamyFakeText: "" })
    expect(room.view(ids.H).hamy!.correctText).toBe("muokattu")
    room.apply(ids.H, { type: "reroll" })
    const redrawn = room.view(ids.H)
    expect(redrawn.hamy!.suggestion!.word).not.toBe(first.word)
    expect(redrawn.word).toBeNull()
    expect(redrawn.hamy!.correctText).toBeNull()
  })

  it("plays with cards by default, and applies the word list from the next round", () => {
    const { room, ids } = setup(["H", "A"])
    room.apply(ids.H, { type: "startRound" })
    expect(room.view(ids.H).hamy!.suggestion).toBeNull()
    const result = room.apply(ids.A, { type: "updateSettings", settings: { wordList: true } })
    expect(result.notice).toContain("sanat sovelluksesta päälle")
    room.apply(ids.H, { type: "reroll" })
    expect(room.view(ids.H).hamy!.suggestion).toBeNull()
    room.apply(ids.H, { type: "skipTurn" })
    room.apply(ids.A, { type: "startRound" })
    expect(room.view(ids.A).hamy!.suggestion).not.toBeNull()
  })

  it("shows authors without scoring and ends the round without points", () => {
    const { room, ids } = setup(["H", "A"], { scoring: false })
    writeRound(room, ids.H, { [ids.A]: "selitys" })
    const v = room.view(ids.H)
    expect(v.phase).toBe("reading")
    expect(v.hamy!.explanations).toHaveLength(2)
    room.apply(ids.H, { type: "endRound" })
    expect(room.view(ids.H).hamyId).toBe(ids.A)
    expect(room.view(ids.H).lastResult).toBeNull()
  })

  it("includes the hämy's fake only when the setting is on", () => {
    const { room, ids } = setup(["H", "A"], { hamyFake: true })
    writeRound(room, ids.H, { [ids.A]: "selitys" }, "hämyn huijaus")
    expect(room.view(ids.H).hamy!.explanations.map((e) => e.kind).sort()).toEqual(["correct", "hamyFake", "player"])
  })

  it("applies settings changes from the next round", () => {
    const { room, ids } = setup(["H", "A"])
    room.apply(ids.H, { type: "startRound" })
    const result = room.apply(ids.A, { type: "updateSettings", settings: { scoring: false } })
    expect(result.notice).toContain("pisteenlasku pois")
    expect(room.view(ids.H).roundSettings?.scoring).toBe(true)
    room.apply(ids.A, { type: "submit", text: "x" })
    room.apply(ids.H, { type: "submitHamy", correctText: "oikea", hamyFakeText: "" })
    room.apply(ids.H, { type: "closeSubmissions" })
    expect(room.view(ids.H).phase).toBe("checking")
  })

  it("announces a winner once, with most points winning", () => {
    const { room, ids } = setup(["H", "A", "B"], { pointsToWin: 2 })
    writeRound(room, ids.H, { [ids.A]: "a", [ids.B]: "b" })
    room.apply(ids.H, { type: "startReading" })
    room.apply(ids.H, { type: "startGuessing" })
    room.apply(ids.H, { type: "setGuess", playerId: ids.B, explanationId: explanationBy(room, ids.H, ids.A) })
    room.apply(ids.H, { type: "startScoring" })
    room.apply(ids.H, { type: "adjust", playerId: ids.A, delta: 1 })
    room.apply(ids.H, { type: "adjust", playerId: ids.A, delta: 1 })
    room.apply(ids.H, { type: "confirmScores" })
    // A has 3 points, H has 2 (nobody guessed correctly): A wins outright.
    let v = room.view(ids.B)
    expect(v.phase).toBe("winner")
    expect(v.winners).toEqual([ids.A])
    expect(() => room.apply(ids.B, { type: "continueGame" })).toThrow(GameError)
    room.apply(ids.H, { type: "continueGame" })
    v = room.view(ids.B)
    expect(v.phase).toBe("idle")
    expect(v.hamyId).toBe(ids.A)
  })

  it("lets only the hämy skip, unless the hämy is away", () => {
    const { room, ids } = setup(["H", "A", "B"])
    room.apply(ids.H, { type: "startRound" })
    expect(() => room.apply(ids.A, { type: "skipTurn" })).toThrow(GameError)
    room.disconnect(ids.H)
    vi.advanceTimersByTime(AWAY_AFTER_MS)
    room.apply(ids.A, { type: "skipTurn" })
    expect(room.view(ids.A).hamyId).toBe(ids.A)
    expect(room.view(ids.A).phase).toBe("idle")
  })

  it("skips away players in rotation", () => {
    const { room, ids } = setup(["H", "A", "B"])
    room.disconnect(ids.A)
    vi.advanceTimersByTime(AWAY_AFTER_MS)
    room.apply(ids.H, { type: "skipTurn" })
    expect(room.view(ids.H).hamyId).toBe(ids.B)
  })

  it("follows the seating order", () => {
    const { room, ids } = setup(["H", "A", "B"])
    room.apply(ids.A, { type: "reorderPlayers", order: [ids.H, ids.B, ids.A] })
    room.apply(ids.H, { type: "skipTurn" })
    expect(room.view(ids.H).hamyId).toBe(ids.B)
  })

  it("rejects duplicate names but restores points to a returning player", () => {
    const { room, ids } = setup(["H", "Mikko"])
    expect(() => room.join("mikko")).toThrow(GameError)
    room.apply(ids.H, { type: "startRound" })
    room.apply(ids.H, { type: "skipTurn" })
    room.apply(ids.H, { type: "removePlayer", playerId: ids.Mikko })
    expect(room.view(ids.H).players.find((p) => p.id === ids.Mikko)!.left).toBe(true)
    // Mikko was the hämy; removing him passes the role on.
    expect(room.view(ids.H).hamyId).toBe(ids.H)
    const back = room.join("Mikko")
    expect(back.playerId).toBe(ids.Mikko)
    expect(room.playerIdForToken(back.token)).toBe(ids.Mikko)
  })

  it("resets scores on a new game after the game ends", () => {
    const { room, ids } = setup(["H", "A"])
    writeRound(room, ids.H, { [ids.A]: "a" })
    room.apply(ids.H, { type: "startReading" })
    room.apply(ids.H, { type: "startGuessing" })
    room.apply(ids.H, { type: "startScoring" })
    room.apply(ids.H, { type: "confirmScores" })
    expect(() => room.apply(ids.A, { type: "newGame" })).toThrow(GameError)
    room.apply(ids.A, { type: "endGame" })
    expect(room.view(ids.A).phase).toBe("gameOver")
    expect(room.view(ids.A).hamyId).toBe(ids.A)
    room.apply(ids.H, { type: "newGame" })
    expect(room.view(ids.A).players.every((p) => p.score === 0)).toBe(true)
    expect(room.view(ids.A).hamyId).toBe(ids.H)
  })
})
