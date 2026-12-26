import { describe, expect, it } from "vitest"
import { MemoryRoomStore } from "../store"
import { buildScenario, listScenarios } from "./scenarios"

const expected: Record<string, { phase: string; viewerIsHamy: boolean }> = {
  lobby: { phase: "idle", viewerIsHamy: true },
  "writing-hamy": { phase: "writing", viewerIsHamy: true },
  "writing-explainer": { phase: "writing", viewerIsHamy: false },
  "writing-no-word": { phase: "writing", viewerIsHamy: false },
  "writing-word-list": { phase: "writing", viewerIsHamy: true },
  checking: { phase: "checking", viewerIsHamy: true },
  "reading-correct-writer": { phase: "reading", viewerIsHamy: false },
  guessing: { phase: "guessing", viewerIsHamy: true },
  scoring: { phase: "scoring", viewerIsHamy: true },
  "round-end": { phase: "idle", viewerIsHamy: false },
  midgame: { phase: "idle", viewerIsHamy: false },
  winner: { phase: "winner", viewerIsHamy: true },
  "game-over": { phase: "gameOver", viewerIsHamy: false },
  "no-scoring": { phase: "reading", viewerIsHamy: true },
}

describe("debug scenarios", () => {
  it("covers every scenario in this test", () => {
    expect(listScenarios().map((s) => s.id).sort()).toEqual(Object.keys(expected).sort())
  })

  for (const { id } of listScenarios()) {
    it(`builds "${id}"`, () => {
      // Random rolls and shuffles: build each several times to catch flaky states.
      for (let i = 0; i < 20; i++) {
        const built = buildScenario(new MemoryRoomStore(), id)!
        const view = built.room.view(built.viewerId)
        expect(view.phase).toBe(expected[id].phase)
        expect(view.hamyId === built.viewerId).toBe(expected[id].viewerIsHamy)
        expect(view.players.every((p) => p.connected && !p.away)).toBe(true)
      }
    })
  }

  it("gives the round-end viewer points in the last result", () => {
    for (let i = 0; i < 20; i++) {
      const built = buildScenario(new MemoryRoomStore(), "round-end")!
      const view = built.room.view(built.viewerId)
      const mine = view.lastResult?.entries.find((e) => e.playerId === built.viewerId)
      expect(mine?.points ?? 0).toBeGreaterThan(0)
      expect(view.lastResult?.cancelled).toBe(false)
    }
  })

  it("marks the correct writer in the correct-writer scenario", () => {
    const built = buildScenario(new MemoryRoomStore(), "reading-correct-writer")!
    expect(built.room.view(built.viewerId).iAmCorrectWriter).toBe(true)
  })
})
