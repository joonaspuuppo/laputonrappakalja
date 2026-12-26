import { describe, expect, it } from "vitest"
import { LIMITS } from "../shared/protocol"
import { WordDeck } from "./words"
import list from "./words.json"

describe("word list", () => {
  it("has unique words that fit the input limits", () => {
    expect(new Set(list.words.map((w) => w.word)).size).toBe(list.words.length)
    for (const w of list.words) {
      expect(w.word.trim()).toBe(w.word)
      expect(w.word.length).toBeGreaterThan(0)
      expect(w.word.length).toBeLessThanOrEqual(LIMITS.wordLength)
      expect(w.explanation.trim().length).toBeGreaterThan(0)
      expect(w.explanation.length).toBeLessThanOrEqual(LIMITS.explanationLength)
      expect(["old", "new"]).toContain(w.era)
    }
  })

  it("doesn't repeat a word until the whole list is used", () => {
    const deck = new WordDeck()
    const drawn = list.words.map(() => deck.draw().word)
    expect(new Set(drawn).size).toBe(list.words.length)
    expect(deck.draw().word).toBeTruthy()
  })
})
