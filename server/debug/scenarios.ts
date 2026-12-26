// Dev-only: predefined game states for local testing. Loaded from the debug menu in the UI.
//
// Scenarios are built by playing real actions through Room.apply, never by poking at
// internal state, so they keep working (and stay valid) as the game logic changes.

import { DEFAULT_SETTINGS, type Action, type DebugScenarioInfo, type Phase, type RoomSettings } from "../../shared/protocol"
import type { Room } from "../room"
import type { RoomStore } from "../store"

interface Scenario extends DebugScenarioInfo {
  build: (store: RoomStore) => { room: Room; viewerId: string }
  /** Play the points animation for the latest round result when loaded. */
  animate?: boolean
}

const NAMES = ["Hanna", "Aino", "Bertta", "Eero", "Ville"]

const FAKES = [
  "Vanha unkarilainen tilavuusmitta, johon mahtuu 0,42 litraa",
  "Alentava nimitys rahtilaivojen matruuseille",
  "Riikinkukko, joka käyskentelee pyrstösulat pystyssä",
  "Murresana, joka tarkoittaa rähisijää",
  "Hidastuva tempo kansanmusiikissa",
  "Keskiaikainen rangaistus leivän varastamisesta",
  "Lappilainen nimitys poron talviturkille",
  "Pieni kalastajavene Pohjanlahdella",
  "Kammottava rumilus henkilöksi",
  "Korviahuumaava meteli",
]
const WORDS = ["Huppuveto", "Akalaatti", "Rämäkkä", "Krookus"]
const CORRECT = ["Alentava nimitys laivaston matruuseille", "Tilavuusmitta Unkarissa", "Korviahuumaava meteli", "Vanha nimitys sahramille"]

/** Drives a room through the game with real actions. */
class Table {
  readonly room: Room
  readonly ids: string[]
  private round = 0

  constructor(store: RoomStore, settings: Partial<RoomSettings> = {}, count = NAMES.length) {
    this.room = store.create({ ...DEFAULT_SETTINGS, ...settings })
    this.ids = NAMES.slice(0, count).map((name) => this.room.addBot(name))
  }

  get hamy(): string {
    return this.room.view(this.ids[0]).hamyId
  }

  get phase(): Phase {
    return this.room.view(this.ids[0]).phase
  }

  do(actor: string, action: Action) {
    this.room.apply(actor, action)
    return this
  }

  private others(): string[] {
    const v = this.room.view(this.ids[0])
    return v.players.filter((p) => !p.left && p.id !== v.hamyId).map((p) => p.id)
  }

  private explanationId(target: "correct" | string): string | undefined {
    const h = this.room.view(this.hamy).hamy!
    return h.explanations.find((e) => (target === "correct" ? e.kind === "correct" : e.kind === "player" && e.authorId === target))?.id
  }

  /** Starts a round and submits explanations for all but `missing` explainers. */
  /** Starts a round. Most hämys share the word, so scenarios do too unless `word` is false. */
  write(missing = 0, word = true) {
    this.round++
    this.do(this.hamy, { type: "startRound" })
    if (word) {
      const suggestion = this.room.view(this.hamy).hamy!.suggestion
      this.do(this.hamy, { type: "setWord", word: suggestion?.word ?? WORDS[this.round % WORDS.length] })
    }
    const others = this.others()
    others.slice(0, others.length - missing).forEach((id, i) => {
      this.do(id, { type: "submit", text: FAKES[(this.round * 3 + i) % FAKES.length] })
    })
    return this
  }

  close(correctWriters: string[] = []) {
    const settings = this.room.view(this.hamy).roundSettings!
    this.do(this.hamy, {
      type: "submitHamy",
      correctText: CORRECT[this.round % CORRECT.length],
      hamyFakeText: settings.hamyFake ? "Hämyn oma huijaus: suomalainen saunavihta" : "",
    })
    this.do(this.hamy, { type: "closeSubmissions" })
    for (const id of correctWriters) this.do(this.hamy, { type: "toggleCorrect", explanationId: this.explanationId(id)! })
    return this
  }

  read() {
    return this.do(this.hamy, { type: "startReading" })
  }

  /**
   * Records guesses with a varied but deterministic pattern. `only` limits how many guessers
   * get a recorded guess, to leave the screen half-filled.
   */
  guess(only?: number) {
    this.do(this.hamy, { type: "startGuessing" })
    const h = this.room.view(this.hamy).hamy!
    const guessers = h.guesserIds.slice(0, only ?? h.guesserIds.length)
    const authors = h.explanations.filter((e) => e.kind === "player").map((e) => e.authorId)
    guessers.forEach((g, i) => {
      const pickCorrect = (i + this.round) % 3 === 0
      const others = authors.filter((a) => a !== g)
      const target = pickCorrect || others.length === 0 ? "correct" : others[(i + this.round) % others.length]
      const explanationId = this.explanationId(target)
      if (explanationId) this.do(this.hamy, { type: "setGuess", playerId: g, explanationId })
    })
    return this
  }

  score() {
    return this.do(this.hamy, { type: "startScoring" })
  }

  confirm() {
    return this.do(this.hamy, { type: "confirmScores" })
  }

  /** Plays complete rounds. Stops early if a winner is announced. */
  playRounds(n: number) {
    for (let i = 0; i < n && this.phase === "idle"; i++) {
      this.write().close().read().guess().score().confirm()
    }
    return this
  }

  /** An explainer (not the hämy), preferring one who scored in the last result. */
  explainer(preferScorer = false): string {
    const v = this.room.view(this.ids[0])
    const others = this.others()
    if (preferScorer && v.lastResult) {
      const scorer = v.lastResult.entries.find((e) => e.points > 0 && others.includes(e.playerId))
      if (scorer) return scorer.playerId
    }
    return others[0]
  }

  /** The explainer who hasn't submitted yet in the current round. */
  nonSubmitter(): string {
    const h = this.room.view(this.hamy).hamy!
    return h.expectedIds.find((id) => !h.submittedIds.includes(id)) ?? this.explainer()
  }

  done(viewerId: string) {
    return { room: this.room, viewerId }
  }
}

const SCENARIOS: Scenario[] = [
  {
    id: "lobby",
    title: "Lobby",
    description: "5 players, no rounds played. You're the hämy.",
    build: (store) => {
      const t = new Table(store)
      return t.done(t.hamy)
    },
  },
  {
    id: "writing-hamy",
    title: "Writing (hämy)",
    description: "Early game, word shared, 2 of 4 explanations in.",
    build: (store) => {
      const t = new Table(store).playRounds(1).write(2)
      return t.done(t.hamy)
    },
  },
  {
    id: "writing-explainer",
    title: "Writing (explainer)",
    description: "Early game, word shared, you haven't submitted yet.",
    build: (store) => {
      const t = new Table(store).playRounds(1).write(1)
      return t.done(t.nonSubmitter())
    },
  },
  {
    id: "writing-no-word",
    title: "Writing (no word shared)",
    description: "Hämy didn't share the word. You haven't submitted yet.",
    build: (store) => {
      const t = new Table(store).playRounds(1).write(1, false)
      return t.done(t.nonSubmitter())
    },
  },
  {
    id: "writing-word-list",
    title: "Writing (word list)",
    description: "Hämy with a word from the built-in list. Nothing shared or saved yet.",
    build: (store) => {
      const t = new Table(store, { wordList: true }).playRounds(1)
      t.do(t.hamy, { type: "startRound" })
      return t.done(t.hamy)
    },
  },
  {
    id: "checking",
    title: "Checking",
    description: "Hämy's own explanation on, nothing marked yet.",
    build: (store) => {
      const t = new Table(store, { hamyFake: true }).playRounds(2).write().close()
      return t.done(t.hamy)
    },
  },
  {
    id: "reading-correct-writer",
    title: "Reading (correct writer)",
    description: "Your explanation was marked correct; you sit out.",
    build: (store) => {
      const t = new Table(store).playRounds(2).write()
      const writer = t.explainer()
      t.close([writer]).read()
      return t.done(writer)
    },
  },
  {
    id: "guessing",
    title: "Guessing",
    description: "Mid-game, half of the guesses recorded.",
    build: (store) => {
      const t = new Table(store).playRounds(4).write().close().read().guess(2)
      return t.done(t.hamy)
    },
  },
  {
    id: "scoring",
    title: "Scoring",
    description: "Points summary with the funniest vote on.",
    build: (store) => {
      const t = new Table(store, { funniestVote: true }).playRounds(4).write().close().read().guess().score()
      return t.done(t.hamy)
    },
  },
  {
    id: "round-end",
    title: "Round end",
    description: "Points just confirmed: animation and summary. You scored.",
    animate: true,
    build: (store) => {
      const t = new Table(store).playRounds(5)
      return t.done(t.explainer(true))
    },
  },
  {
    id: "midgame",
    title: "Mid-game standings",
    description: "8 rounds played, waiting for the next round.",
    build: (store) => {
      const t = new Table(store).playRounds(8)
      return t.done(t.explainer())
    },
  },
  {
    id: "winner",
    title: "Winner (hämy decides)",
    description: "Points to win reached. You're the hämy deciding what's next.",
    build: (store) => {
      const t = new Table(store).playRounds(8)
      const top = Math.max(...t.room.view(t.ids[0]).players.map((p) => p.score))
      // Set the target to the current top score: the next confirmed round announces the winner.
      t.do(t.ids[0], { type: "updateSettings", settings: { pointsToWin: Math.max(1, top) } })
      t.playRounds(1)
      return t.done(t.hamy)
    },
  },
  {
    id: "game-over",
    title: "Game over",
    description: "Game ended after 10 rounds.",
    build: (store) => {
      const t = new Table(store).playRounds(10)
      t.do(t.ids[0], { type: "endGame" })
      return t.done(t.explainer())
    },
  },
  {
    id: "no-scoring",
    title: "Reading without scoring",
    description: "Scoring off: the hämy sees authors.",
    build: (store) => {
      const t = new Table(store, { scoring: false }).write().close()
      return t.done(t.hamy)
    },
  },
]

export function listScenarios(): DebugScenarioInfo[] {
  return SCENARIOS.map(({ id, title, description }) => ({ id, title, description }))
}

export function buildScenario(store: RoomStore, id: string): { room: Room; viewerId: string; animate: boolean } | null {
  const scenario = SCENARIOS.find((s) => s.id === id)
  return scenario ? { ...scenario.build(store), animate: !!scenario.animate } : null
}
