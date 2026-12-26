// Messages between client and server.
import type { ExplanationKind, ScoreEntry } from "./scoring"

export type Roll = 1 | 2 | 3 | 4 | 5 | "?"

export interface RoomSettings {
  scoring: boolean
  pointsToWin: number | null
  hamyFake: boolean
  funniestVote: boolean
  /** Words come from the built-in list instead of the physical cards. */
  wordList: boolean
}

export const DEFAULT_SETTINGS: RoomSettings = {
  scoring: true,
  pointsToWin: null,
  hamyFake: false,
  funniestVote: false,
  wordList: false,
}

export const LIMITS = {
  nameLength: 20,
  explanationLength: 300,
  wordLength: 60,
  pointsToWinMax: 999,
}

export type Phase =
  | "idle" // waiting for the hämy to start a round
  | "writing"
  | "checking"
  | "reading"
  | "guessing"
  | "scoring"
  | "winner" // winner announced, waiting for the hämy's decision
  | "gameOver"

export interface PlayerView {
  id: string
  name: string
  score: number
  connected: boolean
  /** Disconnected long enough to be skipped in rotation. */
  away: boolean
  left: boolean
}

export interface ExplanationView {
  id: string
  kind: ExplanationKind
  authorId: string
  text: string
}

export interface RoundResultView {
  id: number
  cancelled: boolean
  entries: ScoreEntry[]
  /** The hämy of the finished round. */
  hamyId: string
  /** The word, if the hämy shared it. */
  word: string | null
  /** Everything written this round, shown to all once the round is over. */
  explanations: { authorId: string; kind: ExplanationKind; text: string }[]
}

/** A word drawn from the built-in list. */
export interface WordSuggestion {
  word: string
  explanation: string
}

/** Round details only the hämy receives. */
export interface HamyRoundView {
  roll: Roll
  /** The word to play and a prefilled explanation when the word list is on; null when playing with cards. */
  suggestion: WordSuggestion | null
  submittedIds: string[]
  expectedIds: string[]
  /** The hämy's saved correct explanation, or null if not saved yet this round. */
  correctText: string | null
  /** The hämy's saved own fake explanation (if the setting is on), or null. */
  hamyFakeText: string | null
  /** Checking: all explanations. Reading onwards: the read list in reading order. */
  explanations: ExplanationView[]
  correctWriterIds: string[]
  guesserIds: string[]
  guesses: Record<string, string>
  funniestIds: string[]
  adjustments: Record<string, number>
  preview: ScoreEntry[] | null
}

export interface RoomView {
  code: string
  me: string
  /** Seating order. Departed players last. */
  players: PlayerView[]
  settings: RoomSettings
  /** Settings in effect for the current round. */
  roundSettings: RoomSettings | null
  phase: Phase
  /** Increments every time a round starts (including restarts after a cancelled round). */
  roundId: number
  hamyId: string
  /** The hämy is disconnected or gone, so anyone may act on their behalf. */
  hamyAway: boolean
  /** The word being explained, if the hämy typed it in. Shown to everyone. */
  word: string | null
  mySubmission: string | null
  iAmCorrectWriter: boolean
  hamy: HamyRoundView | null
  lastResult: RoundResultView | null
  winners: string[]
}

export type Action =
  | { type: "startRound" }
  /** Rolls a new card number, or draws a new word when the word list is on. */
  | { type: "reroll" }
  /** Hämy shares the word with the explainers; an empty word removes it. */
  | { type: "setWord"; word: string }
  | { type: "submit"; text: string }
  | { type: "submitHamy"; correctText: string; hamyFakeText: string }
  | { type: "closeSubmissions" }
  | { type: "toggleCorrect"; explanationId: string }
  | { type: "cancelRound"; reason: "multipleCorrect" | "duplicates" }
  | { type: "startReading" }
  | { type: "startGuessing" }
  | { type: "setGuess"; playerId: string; explanationId: string | null }
  | { type: "startScoring" }
  | { type: "backToGuessing" }
  | { type: "toggleFunniest"; explanationId: string }
  | { type: "adjust"; playerId: string; delta: number }
  | { type: "confirmScores" }
  | { type: "endRound" }
  | { type: "skipTurn" }
  | { type: "continueGame" }
  | { type: "endGame" }
  | { type: "newGame" }
  | { type: "updateSettings"; settings: Partial<RoomSettings> }
  | { type: "reorderPlayers"; order: string[] }
  | { type: "removePlayer"; playerId: string }
  | { type: "leave" }

export type Ack<T = object> = ({ ok: true } & T) | { ok: false; error: string; code?: "notFound" | "invalidToken" }

export interface DebugScenarioInfo {
  id: string
  title: string
  description: string
}

/** Dev-only events. The server registers them only when started with --debug (see server/index.ts). */
export interface DebugClientToServer {
  "debug:scenarios": (payload: null, ack: (res: Ack<{ scenarios: DebugScenarioInfo[] }>) => void) => void
  /** seenResultId: round result the client should treat as already seen (so no animation plays). */
  "debug:load": (payload: { id: string }, ack: (res: Ack<{ code: string; token: string; seenResultId: number }>) => void) => void
  "debug:become": (payload: { code: string; playerId: string }, ack: (res: Ack<{ token: string }>) => void) => void
}

export interface ClientToServer extends DebugClientToServer {
  create: (payload: { name: string; settings: RoomSettings }, ack: (res: Ack<{ code: string; token: string }>) => void) => void
  join: (payload: { code: string; name: string }, ack: (res: Ack<{ code: string; token: string }>) => void) => void
  resume: (payload: { code: string; token: string }, ack: (res: Ack) => void) => void
  action: (action: Action, ack: (res: Ack) => void) => void
}

export interface ServerToClient {
  state: (view: RoomView) => void
  notice: (message: string) => void
  removed: () => void
}

export const CODE_ALPHABET = "BCDFGHJKLMNPQRSTVWXZ"
export const CODE_LENGTH = 5

export function normalizeCode(input: string): string {
  return input.trim().toUpperCase()
}
