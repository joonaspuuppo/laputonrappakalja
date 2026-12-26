import { randomInt } from "node:crypto"
import type { WordSuggestion } from "../shared/protocol"
import list from "./words.json"

/**
 * Draws words for one room. A drawn word never comes back, whether it was played or skipped.
 * Old and new words are equally likely while both last. Only if the whole list runs out does it start over.
 */
export class WordDeck {
  private used = new Set<string>()

  draw(): WordSuggestion {
    if (this.used.size === list.words.length) this.used.clear()
    const unused = list.words.filter((w) => !this.used.has(w.word))
    const era = randomInt(2) === 0 ? "old" : "new"
    const preferred = unused.filter((w) => w.era === era)
    const available = preferred.length > 0 ? preferred : unused
    const { word, explanation } = available[randomInt(available.length)]
    this.used.add(word)
    return { word, explanation }
  }
}
