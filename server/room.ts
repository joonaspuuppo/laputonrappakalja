import { randomInt, randomUUID } from "node:crypto"
import {
  LIMITS,
  type Action,
  type ExplanationView,
  type Phase,
  type Roll,
  type RoomSettings,
  type RoomView,
  type RoundResultView,
  type WordSuggestion,
} from "../shared/protocol"
import { scoreCancelledRound, scoreRound, type ScoreEntry } from "../shared/scoring"
import { WordDeck } from "./words"

/** A disconnected player counts as away (skipped, replaceable as hämy) after this long. */
export const AWAY_AFTER_MS = 60_000
const ADJUST_LIMIT = 99

export class GameError extends Error {}

interface Player {
  id: string
  token: string
  name: string
  score: number
  sockets: number
  disconnectedAt: number | null
  left: boolean
  /** Simulated player created by the dev-only debug tools. Always counts as connected. */
  bot?: boolean
}

interface Round {
  settings: RoomSettings
  roll: Roll
  suggestion: WordSuggestion | null
  word: string | null
  submissions: Map<string, string>
  correctText: string | null
  hamyFakeText: string | null
  explanations: ExplanationView[]
  correctWriterIds: Set<string>
  readOrder: string[]
  guesses: Map<string, string>
  funniest: Set<string>
  adjustments: Map<string, number>
}

export interface ActionResult {
  notice?: string
  /** Players whose sessions must be ended (removed or left). */
  ended?: string[]
}

const ROLLS: Roll[] = [1, 2, 3, 4, 5, "?"]

function shuffle<T>(items: T[]): T[] {
  const a = [...items]
  for (let i = a.length - 1; i > 0; i--) {
    const j = randomInt(i + 1)
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

export function cleanName(input: unknown): string {
  if (typeof input !== "string") throw new GameError("Anna nimi.")
  const name = input.trim().replace(/\s+/g, " ")
  if (!name) throw new GameError("Anna nimi.")
  if (name.length > LIMITS.nameLength) throw new GameError(`Nimi saa olla enintään ${LIMITS.nameLength} merkkiä.`)
  return name
}

function cleanText(input: unknown, emptyMessage: string, allowEmpty = false): string {
  if (typeof input !== "string") throw new GameError(emptyMessage)
  const text = input.trim()
  if (!text && !allowEmpty) throw new GameError(emptyMessage)
  if (text.length > LIMITS.explanationLength) {
    throw new GameError(`Selitys saa olla enintään ${LIMITS.explanationLength} merkkiä.`)
  }
  return text
}

export function cleanSettings(input: unknown, base: RoomSettings): RoomSettings {
  if (typeof input !== "object" || input === null) throw new GameError("Virheelliset asetukset.")
  const s = input as Partial<Record<keyof RoomSettings, unknown>>
  const result = { ...base }
  for (const key of ["scoring", "hamyFake", "funniestVote", "wordList"] as const) {
    if (s[key] !== undefined) {
      if (typeof s[key] !== "boolean") throw new GameError("Virheelliset asetukset.")
      result[key] = s[key]
    }
  }
  if (s.pointsToWin !== undefined) {
    const p = s.pointsToWin
    if (p !== null && (typeof p !== "number" || !Number.isInteger(p) || p < 1 || p > LIMITS.pointsToWinMax)) {
      throw new GameError(`Voittopisteiden pitää olla 1–${LIMITS.pointsToWinMax}.`)
    }
    result.pointsToWin = p
  }
  return result
}

export class Room {
  readonly code: string
  lastActivity = Date.now()
  settings: RoomSettings
  private players: Player[] = []
  private hamyId = ""
  private phase: Phase = "idle"
  private round: Round | null = null
  private lastResult: RoundResultView | null = null
  private resultSeq = 0
  private roundSeq = 0
  private winners: string[] = []
  private deck = new WordDeck()
  /** Points-to-win target that has already been announced, so it isn't announced twice. */
  private announcedTarget: number | null = null

  constructor(code: string, settings: RoomSettings) {
    this.code = code
    this.settings = settings
  }

  touch() {
    this.lastActivity = Date.now()
  }

  // ---- Players and sessions ----

  /** Adds a player, or lets a returning player back in by name. Returns the session token. */
  join(rawName: string): { playerId: string; token: string; notice: string } {
    const name = cleanName(rawName)
    const existing = this.players.find((p) => p.name.toLocaleLowerCase("fi") === name.toLocaleLowerCase("fi"))
    if (existing && !existing.left && existing.sockets > 0) {
      throw new GameError("Nimi on jo käytössä tässä pelissä. Valitse toinen nimi.")
    }
    let player: Player
    let notice: string
    if (existing) {
      // A departed player rejoining, or a disconnected player continuing on another device.
      player = existing
      player.token = randomUUID()
      if (player.left) {
        player.left = false
        this.players = [...this.activePlayers().filter((p) => p !== player), player, ...this.departedPlayers()]
        notice = `${player.name} palasi peliin.`
      } else {
        notice = `${player.name} jatkaa toisella laitteella.`
      }
    } else {
      player = { id: randomUUID(), token: randomUUID(), name, score: 0, sockets: 0, disconnectedAt: null, left: false }
      this.players = [...this.activePlayers(), player, ...this.departedPlayers()]
      notice = `${player.name} liittyi peliin.`
    }
    if (!this.hamyId || this.player(this.hamyId)?.left) this.hamyId = player.id
    this.touch()
    return { playerId: player.id, token: player.token, notice }
  }

  /** Dev-only: adds a simulated player that always counts as connected. */
  addBot(name: string): string {
    const { playerId } = this.join(name)
    this.player(playerId)!.bot = true
    return playerId
  }

  /** Dev-only: the session token of any player, so the debug menu can switch perspective. */
  tokenFor(playerId: string): string | null {
    const p = this.player(playerId)
    return p && !p.left ? p.token : null
  }

  playerIdForToken(token: unknown): string | null {
    if (typeof token !== "string") return null
    return this.players.find((p) => p.token === token && !p.left)?.id ?? null
  }

  connect(playerId: string) {
    const p = this.player(playerId)
    if (!p) return
    p.sockets++
    p.disconnectedAt = null
    this.touch()
  }

  disconnect(playerId: string) {
    const p = this.player(playerId)
    if (!p) return
    p.sockets = Math.max(0, p.sockets - 1)
    if (p.sockets === 0) p.disconnectedAt = Date.now()
  }

  /** Clears a player's connections after their session was ended (removed or left). */
  disconnectAll(playerId: string) {
    const p = this.player(playerId)
    if (!p) return
    p.sockets = 0
    p.disconnectedAt = Date.now()
  }

  connectedCount(): number {
    return this.players.filter((p) => p.sockets > 0).length
  }

  private player(id: string): Player | undefined {
    return this.players.find((p) => p.id === id)
  }

  private activePlayers(): Player[] {
    return this.players.filter((p) => !p.left)
  }

  private departedPlayers(): Player[] {
    return this.players.filter((p) => p.left)
  }

  private isAway(p: Player, now = Date.now()): boolean {
    if (p.bot && !p.left) return false
    return p.left || (p.sockets === 0 && p.disconnectedAt !== null && now - p.disconnectedAt >= AWAY_AFTER_MS)
  }

  private hamyAway(): boolean {
    const h = this.player(this.hamyId)
    return !h || this.isAway(h)
  }

  private nextHamyId(): string {
    const n = this.players.length
    const start = this.players.findIndex((p) => p.id === this.hamyId)
    for (let i = 1; i <= n; i++) {
      const p = this.players[(start + i + n) % n]
      if (!this.isAway(p)) return p.id
    }
    for (let i = 1; i <= n; i++) {
      const p = this.players[(start + i + n) % n]
      if (!p.left) return p.id
    }
    return this.hamyId
  }

  private rotate() {
    this.hamyId = this.nextHamyId()
    this.round = null
    this.phase = "idle"
  }

  // ---- Actions ----

  apply(actorId: string, action: Action): ActionResult {
    const actor = this.player(actorId)
    if (!actor || actor.left) throw new GameError("Et ole enää mukana tässä pelissä.")
    if (typeof action !== "object" || action === null) throw new GameError("Virheellinen toiminto.")
    this.touch()
    const isHamy = actorId === this.hamyId
    const requireHamy = () => {
      if (!isHamy) throw new GameError("Vain hämy voi tehdä tämän.")
    }
    const requirePhase = (...phases: Phase[]) => {
      if (!phases.includes(this.phase)) throw new GameError("Tämä ei ole mahdollista juuri nyt.")
    }
    const round = () => {
      if (!this.round) throw new GameError("Kierros ei ole käynnissä.")
      return this.round
    }

    switch (action.type) {
      case "startRound":
        requirePhase("idle")
        requireHamy()
        this.startRound()
        return {}

      case "reroll": {
        requirePhase("writing")
        requireHamy()
        const r = round()
        if (r.settings.wordList) {
          r.suggestion = this.deck.draw()
          // Saved explanations belong to the previous word.
          r.correctText = null
          r.hamyFakeText = null
        } else {
          r.roll = ROLLS[randomInt(ROLLS.length)]
        }
        // Either way the word changes.
        r.word = null
        return {}
      }

      case "setWord": {
        requirePhase("writing")
        requireHamy()
        if (typeof action.word !== "string") throw new GameError("Virheellinen sana.")
        const word = action.word.trim()
        if (word.length > LIMITS.wordLength) throw new GameError(`Sana saa olla enintään ${LIMITS.wordLength} merkkiä.`)
        const { suggestion } = round()
        if (suggestion && word && word !== suggestion.word) throw new GameError("Sovelluksen antamaa sanaa ei voi muokata.")
        round().word = word || null
        return {}
      }

      case "submit": {
        requirePhase("writing")
        if (isHamy) throw new GameError("Hämy kirjoittaa oikean vastauksen.")
        round().submissions.set(actorId, cleanText(action.text, "Kirjoita selitys."))
        return {}
      }

      case "submitHamy": {
        requirePhase("writing")
        requireHamy()
        const r = round()
        r.correctText = cleanText(action.correctText, "Kirjoita oikea vastaus.")
        r.hamyFakeText = r.settings.hamyFake ? cleanText(action.hamyFakeText, "", true) || null : null
        return {}
      }

      case "closeSubmissions": {
        requirePhase("writing")
        requireHamy()
        const r = round()
        if (!r.correctText) throw new GameError("Tallenna oikea vastaus ennen kuin suljet selitykset.")
        const correctText = r.correctText
        const hamyFakeText = r.hamyFakeText
        const explanations: ExplanationView[] = [{ id: randomUUID(), kind: "correct", authorId: this.hamyId, text: correctText }]
        if (hamyFakeText) explanations.push({ id: randomUUID(), kind: "hamyFake", authorId: this.hamyId, text: hamyFakeText })
        for (const p of this.activePlayers()) {
          const text = r.submissions.get(p.id)
          if (text && p.id !== this.hamyId) explanations.push({ id: randomUUID(), kind: "player", authorId: p.id, text })
        }
        r.explanations = explanations
        if (r.settings.scoring) {
          this.phase = "checking"
        } else {
          r.readOrder = shuffle(explanations.map((e) => e.id))
          this.phase = "reading"
        }
        return {}
      }

      case "toggleCorrect": {
        requirePhase("checking")
        requireHamy()
        const r = round()
        const e = r.explanations.find((x) => x.id === action.explanationId)
        if (!e || e.kind !== "player") throw new GameError("Tätä selitystä ei voi merkitä.")
        if (r.correctWriterIds.has(e.authorId)) r.correctWriterIds.delete(e.authorId)
        else r.correctWriterIds.add(e.authorId)
        return {}
      }

      case "cancelRound": {
        requirePhase("checking")
        requireHamy()
        const r = round()
        if (action.reason === "multipleCorrect" && r.correctWriterIds.size < 2) {
          throw new GameError("Merkitse ensin vähintään kaksi oikeaa vastausta.")
        }
        if (r.correctWriterIds.size > 0) {
          const entries = scoreCancelledRound(this.resultPlayerIds(), [...r.correctWriterIds])
          this.applyResult(entries, true, r)
        }
        const next = this.settings.wordList ? "Hämy saa uuden sanan." : "Hämy nostaa uuden kortin."
        const reason = action.reason === "duplicates" ? "samanlaisten selitysten takia" : "useamman oikean vastauksen takia"
        this.startRound()
        return { notice: `Kierros keskeytettiin ${reason}. ${next}` }
      }

      case "startReading": {
        requirePhase("checking")
        requireHamy()
        const r = round()
        if (r.correctWriterIds.size > 1) throw new GameError("Useampi oikea vastaus: kierros pitää keskeyttää.")
        r.readOrder = shuffle(r.explanations.filter((e) => !r.correctWriterIds.has(e.authorId) || e.kind !== "player").map((e) => e.id))
        this.phase = "reading"
        return {}
      }

      case "startGuessing":
        requirePhase("reading")
        requireHamy()
        if (!round().settings.scoring) throw new GameError("Pisteenlasku ei ole käytössä.")
        this.phase = "guessing"
        return {}

      case "setGuess": {
        requirePhase("guessing")
        requireHamy()
        const r = round()
        if (!this.guesserIds().includes(action.playerId)) throw new GameError("Tämä pelaaja ei arvaa tällä kierroksella.")
        if (action.explanationId === null) {
          r.guesses.delete(action.playerId)
        } else {
          if (!r.readOrder.includes(action.explanationId)) throw new GameError("Tuntematon selitys.")
          r.guesses.set(action.playerId, action.explanationId)
        }
        return {}
      }

      case "startScoring":
        requirePhase("guessing")
        requireHamy()
        this.phase = "scoring"
        return {}

      case "backToGuessing":
        requirePhase("scoring")
        requireHamy()
        this.phase = "guessing"
        return {}

      case "toggleFunniest": {
        requirePhase("scoring")
        requireHamy()
        const r = round()
        if (!r.settings.funniestVote) throw new GameError("Hauskimman selityksen äänestys ei ole käytössä.")
        const e = r.explanations.find((x) => x.id === action.explanationId)
        if (!e || e.kind === "correct" || !r.readOrder.includes(e.id)) throw new GameError("Tätä selitystä ei voi valita.")
        if (r.funniest.has(e.id)) r.funniest.delete(e.id)
        else r.funniest.add(e.id)
        return {}
      }

      case "adjust": {
        requirePhase("scoring")
        requireHamy()
        const r = round()
        if (!this.resultPlayerIds().includes(action.playerId)) throw new GameError("Tuntematon pelaaja.")
        if (action.delta !== 1 && action.delta !== -1) throw new GameError("Virheellinen muutos.")
        const next = (r.adjustments.get(action.playerId) ?? 0) + action.delta
        r.adjustments.set(action.playerId, Math.max(-ADJUST_LIMIT, Math.min(ADJUST_LIMIT, next)))
        return {}
      }

      case "confirmScores": {
        requirePhase("scoring")
        requireHamy()
        this.applyResult(this.computeScores(round()), false, round())
        const target = this.settings.pointsToWin
        if (this.settings.scoring && target !== null && (this.announcedTarget === null || target > this.announcedTarget)) {
          const reached = this.activePlayers().filter((p) => p.score >= target)
          if (reached.length > 0) {
            const best = Math.max(...reached.map((p) => p.score))
            this.winners = reached.filter((p) => p.score === best).map((p) => p.id)
            this.announcedTarget = target
            this.round = null
            this.phase = "winner"
            return {}
          }
        }
        this.rotate()
        return {}
      }

      case "endRound":
        requirePhase("reading")
        requireHamy()
        if (round().settings.scoring) throw new GameError("Kirjaa ensin arvaukset.")
        this.rotate()
        return {}

      case "skipTurn": {
        // The hämy can skip until reading starts. If the hämy is away, anyone can skip at any point of the round.
        if (isHamy) requirePhase("idle", "writing", "checking")
        else if (this.hamyAway()) requirePhase("idle", "writing", "checking", "reading", "guessing", "scoring")
        else throw new GameError("Vain hämy voi ohittaa vuoronsa.")
        const hamyName = this.player(this.hamyId)?.name ?? "Hämy"
        this.rotate()
        return { notice: isHamy ? `${hamyName} ohitti hämyvuoronsa.` : `${actor.name} ohitti hämyn ${hamyName} vuoron.` }
      }

      case "continueGame":
        requirePhase("winner")
        if (!isHamy && !this.hamyAway()) throw new GameError("Vain hämy voi päättää jatkosta.")
        this.winners = []
        this.rotate()
        return { notice: "Peli jatkuu!" }

      case "endGame":
        if (this.phase === "gameOver") return {}
        if (this.phase === "winner" && !isHamy && !this.hamyAway()) throw new GameError("Vain hämy voi päättää jatkosta.")
        this.round = null
        this.phase = "gameOver"
        return { notice: `${actor.name} lopetti pelin.` }

      case "newGame":
        requirePhase("gameOver")
        for (const p of this.players) p.score = 0
        this.lastResult = null
        this.winners = []
        this.announcedTarget = null
        // Whoever starts the new game is its first hämy.
        this.hamyId = actor.id
        this.phase = "idle"
        return { notice: `${actor.name} aloitti uuden pelin.` }

      case "updateSettings": {
        const before = this.settings
        const after = cleanSettings(action.settings, before)
        this.settings = after
        const changes = describeSettingChanges(before, after)
        return changes ? { notice: `${actor.name} muutti asetuksia: ${changes}.` } : {}
      }

      case "reorderPlayers": {
        const active = this.activePlayers()
        const order = action.order
        if (!Array.isArray(order) || order.length !== active.length || new Set(order).size !== order.length) {
          throw new GameError("Virheellinen järjestys.")
        }
        const byId = new Map(active.map((p) => [p.id, p]))
        const reordered = order.map((id) => byId.get(id))
        if (reordered.some((p) => !p)) throw new GameError("Virheellinen järjestys.")
        this.players = [...(reordered as Player[]), ...this.departedPlayers()]
        return {}
      }

      case "removePlayer": {
        if (action.playerId === actorId) throw new GameError("Käytä Poistu pelistä -toimintoa.")
        const target = this.player(action.playerId)
        if (!target || target.left) throw new GameError("Pelaajaa ei löytynyt.")
        this.markLeft(target)
        return { notice: `${actor.name} poisti pelaajan ${target.name}.`, ended: [target.id] }
      }

      case "leave":
        this.markLeft(actor)
        return { notice: `${actor.name} poistui pelistä.`, ended: [actor.id] }

      default:
        throw new GameError("Tuntematon toiminto.")
    }
  }

  private startRound() {
    this.roundSeq++
    this.round = {
      settings: { ...this.settings },
      roll: ROLLS[randomInt(ROLLS.length)],
      suggestion: this.settings.wordList ? this.deck.draw() : null,
      word: null,
      submissions: new Map(),
      correctText: null,
      hamyFakeText: null,
      explanations: [],
      correctWriterIds: new Set(),
      readOrder: [],
      guesses: new Map(),
      funniest: new Set(),
      adjustments: new Map(),
    }
    this.phase = "writing"
  }

  private markLeft(p: Player) {
    p.left = true
    p.token = randomUUID()
    this.players = [...this.activePlayers(), ...this.departedPlayers()]
    this.round?.submissions.delete(p.id)
    this.round?.guesses.delete(p.id)
    if (p.id === this.hamyId && this.phase !== "winner" && this.phase !== "gameOver") {
      this.rotate()
    }
  }

  /** Players listed in round results: everyone active, plus anyone who scored. */
  private resultPlayerIds(): string[] {
    return this.activePlayers().map((p) => p.id)
  }

  private guesserIds(): string[] {
    const r = this.round
    return this.activePlayers()
      .filter((p) => p.id !== this.hamyId && !r?.correctWriterIds.has(p.id))
      .map((p) => p.id)
  }

  private computeScores(r: Round): ScoreEntry[] {
    const read = new Set(r.readOrder)
    return scoreRound({
      hamyId: this.hamyId,
      playerIds: this.resultPlayerIds(),
      explanations: r.explanations.filter((e) => read.has(e.id)),
      correctWriterIds: [...r.correctWriterIds],
      guesses: Object.fromEntries(r.guesses),
      funniestExplanationIds: [...r.funniest],
      adjustments: Object.fromEntries(r.adjustments),
    })
  }

  private applyResult(entries: ScoreEntry[], cancelled: boolean, r: Round) {
    for (const e of entries) {
      const p = this.player(e.playerId)
      if (p) p.score += e.points
    }
    const explanations = r.explanations.map(({ authorId, kind, text }) => ({ authorId, kind, text }))
    this.lastResult = { id: ++this.resultSeq, cancelled, entries, hamyId: this.hamyId, word: r.word, explanations }
  }

  // ---- Views ----

  view(playerId: string): RoomView {
    const now = Date.now()
    const r = this.round
    const isHamy = playerId === this.hamyId
    let hamy: RoomView["hamy"] = null
    if (isHamy && r) {
      const inReadPhases = this.phase === "reading" || this.phase === "guessing" || this.phase === "scoring"
      const explanations = inReadPhases
        ? r.readOrder.map((id) => r.explanations.find((e) => e.id === id)!).filter(Boolean)
        : r.explanations
      hamy = {
        roll: r.roll,
        suggestion: r.suggestion,
        submittedIds: [...r.submissions.keys()],
        correctText: r.correctText,
        hamyFakeText: r.hamyFakeText,
        expectedIds: this.activePlayers()
          .filter((p) => p.id !== this.hamyId)
          .map((p) => p.id),
        explanations,
        correctWriterIds: [...r.correctWriterIds],
        guesserIds: this.guesserIds(),
        guesses: Object.fromEntries(r.guesses),
        funniestIds: [...r.funniest],
        adjustments: Object.fromEntries(r.adjustments),
        preview: this.phase === "scoring" ? this.computeScores(r) : null,
      }
    }
    return {
      code: this.code,
      me: playerId,
      players: this.players.map((p) => ({
        id: p.id,
        name: p.name,
        score: p.score,
        connected: p.sockets > 0 || !!p.bot,
        away: this.isAway(p, now),
        left: p.left,
      })),
      settings: this.settings,
      roundSettings: r?.settings ?? null,
      phase: this.phase,
      roundId: this.roundSeq,
      hamyId: this.hamyId,
      hamyAway: this.hamyAway(),
      word: r?.word ?? null,
      mySubmission: r?.submissions.get(playerId) ?? null,
      iAmCorrectWriter: r?.correctWriterIds.has(playerId) ?? false,
      hamy,
      lastResult: this.lastResult,
      winners: this.winners,
    }
  }
}

function describeSettingChanges(before: RoomSettings, after: RoomSettings): string {
  const onOff = (v: boolean) => (v ? "päälle" : "pois")
  const changes: string[] = []
  if (before.scoring !== after.scoring) changes.push(`pisteenlasku ${onOff(after.scoring)}`)
  if (before.pointsToWin !== after.pointsToWin) {
    changes.push(after.pointsToWin === null ? "ei voittopisteitä" : `voittoon ${after.pointsToWin} pistettä`)
  }
  if (before.hamyFake !== after.hamyFake) changes.push(`hämyn oma selitys ${onOff(after.hamyFake)}`)
  if (before.funniestVote !== after.funniestVote) changes.push(`hauskimman selityksen äänestys ${onOff(after.funniestVote)}`)
  if (before.wordList !== after.wordList) changes.push(`sanat sovelluksesta ${onOff(after.wordList)}`)
  return changes.join(", ")
}
