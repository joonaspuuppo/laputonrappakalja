import { useState } from "react"
import { LIMITS, type ExplanationView, type RoomView } from "../../../shared/protocol"
import { describeReason } from "../../../shared/scoring"
import { useToast } from "../components/Toasts"
import { drafts } from "../storage"
import { nameOf, useAction } from "./util"

function explanationLabel(view: RoomView, e: ExplanationView): string {
  if (e.kind === "correct") return "Oikea vastaus"
  if (e.kind === "hamyFake") return "Oma huijauksesi"
  return nameOf(view, e.authorId)
}

export function HamyIdle({ view }: { view: RoomView }) {
  const act = useAction()
  return (
    <section className="panel center stack">
      <h1>Olet hämy</h1>
      <p className="muted">{view.settings.wordList ? "Aloita kierros" : "Nosta kortti ja aloita kierros"}, kun kaikki ovat valmiita.</p>
      <button className="btn btn-primary btn-large" onClick={() => act({ type: "startRound" })}>
        Aloita kierros
      </button>
    </section>
  )
}

/** Optional: the hämy shares the word so explainers can start before the correct explanation is written. */
function HamyWord({ view }: { view: RoomView }) {
  const act = useAction()
  const [editing, setEditing] = useState(view.word === null)
  const [word, setWord] = useState(view.word ?? "")
  const [busy, setBusy] = useState(false)
  // A re-roll clears the word on the server; go back to the input.
  const [seen, setSeen] = useState(view.word)
  if (seen !== view.word) {
    setSeen(view.word)
    if (view.word === null) {
      setEditing(true)
      setWord("")
    }
  }

  const share = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true)
    const ok = await act({ type: "setWord", word })
    setBusy(false)
    if (ok && word.trim()) setEditing(false)
  }

  if (!editing && view.word !== null) {
    return (
      <div className="shared-word">
        <div>
          <div className="roll-label">Sana näkyy selittäjille</div>
          <div className="shared-word-text">{view.word}</div>
        </div>
        <button
          className="btn btn-secondary btn-small"
          onClick={() => {
            setWord(view.word ?? "")
            setEditing(true)
          }}
        >
          Muokkaa
        </button>
      </div>
    )
  }

  return (
    <form className="stack-small" onSubmit={share}>
      <label className="field">
        <span>Sana</span>
        <input className="input" value={word} maxLength={LIMITS.wordLength} onChange={(e) => setWord(e.target.value)} autoComplete="off" />
      </label>
      <div className="row word-actions">
        {view.word !== null && (
          <button type="button" className="link-button" onClick={() => setEditing(false)}>
            Peruuta
          </button>
        )}
        <button className="btn btn-secondary" type="submit" disabled={busy || (!word.trim() && view.word === null)}>
          {view.word !== null && !word.trim() ? "Poista sana" : "Näytä selittäjille"}
        </button>
      </div>
    </form>
  )
}

/** A word from the built-in list: it can be shared or skipped, but not edited. */
function ListWord({ word, shared }: { word: string; shared: boolean }) {
  const act = useAction()
  const [busy, setBusy] = useState(false)
  const share = async () => {
    setBusy(true)
    await act({ type: "setWord", word })
    setBusy(false)
  }
  return (
    <div className="shared-word">
      <div>
        <div className="roll-label">{shared ? "Sana näkyy selittäjille" : "Sana"}</div>
        <div className="shared-word-text">{word}</div>
      </div>
      {!shared && (
        <button className="btn btn-secondary btn-small" disabled={busy} onClick={share}>
          Näytä selittäjille
        </button>
      )}
    </div>
  )
}

export function HamyWriting({ view }: { view: RoomView }) {
  const act = useAction()
  const toast = useToast()
  const h = view.hamy!
  const settings = view.roundSettings!
  const saved = h.correctText !== null
  const suggestion = h.suggestion
  const draftKey = `${view.code}:${view.roundId}:${suggestion ? `${suggestion.word}:` : ""}`
  const correctKey = `${draftKey}correct`
  const fakeKey = `${draftKey}fake`
  const [editing, setEditing] = useState(!saved)
  const [correct, setCorrect] = useState(() => h.correctText ?? (drafts.get(correctKey) || suggestion?.explanation || ""))
  const [fake, setFake] = useState(() => h.hamyFakeText ?? drafts.get(fakeKey))
  const [busy, setBusy] = useState(false)
  const submitted = new Set(h.submittedIds)
  const missing = h.expectedIds.filter((id) => !submitted.has(id))

  const save = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true)
    const ok = await act({ type: "submitHamy", correctText: correct, hamyFakeText: settings.hamyFake ? fake : "" })
    setBusy(false)
    if (ok) {
      setEditing(false)
      drafts.set(correctKey, "")
      drafts.set(fakeKey, "")
      toast("Oikea vastaus tallennettu!")
    }
  }

  const close = () =>
    act(
      { type: "closeSubmissions" },
      missing.length > 0
        ? {
            message: "Kaikki eivät ole vielä lähettäneet selityksiään. Suljetaanko selitykset silti?",
            confirmLabel: "Sulje selitykset",
          }
        : undefined,
    )

  return (
    <section className="panel stack">
      {suggestion ? (
        <div className="roll">
          <p className="muted small">Lue sana ääneen ja näytä se selittäjille. Voit muokata selitystä tarvittaessa.</p>
          <button
            className="btn btn-secondary btn-small"
            onClick={() =>
              act(
                { type: "reroll" },
                view.word !== null || h.submittedIds.length > 0
                  ? {
                      message: "Ohitetaanko sana ja arvotaanko uusi? Muut ovat ehkä jo alkaneet selittää nykyistä. Kerro heille uusi sana.",
                      confirmLabel: "Ohita sana",
                    }
                  : undefined,
              )
            }
          >
            Ohita sana
          </button>
        </div>
      ) : (
        <div className="roll">
          <div>
            <div className="roll-label">Kortin sana nro</div>
            <div className="roll-value">{h.roll}</div>
          </div>
          <button className="btn btn-secondary btn-small" onClick={() => act({ type: "reroll" })}>
            Arvo uudelleen
          </button>
        </div>
      )}
      {!suggestion && h.roll === "?" && <p className="muted">Kysymysmerkki: valitse kortista vapaasti mikä tahansa sana.</p>}

      {suggestion ? <ListWord word={suggestion.word} shared={view.word !== null} /> : <HamyWord view={view} />}

      {saved && !editing ? (
        <div className="stack-small">
          <h3>Oikea vastaus tallennettu ✓</h3>
          <blockquote className="my-explanation">{h.correctText}</blockquote>
          {settings.hamyFake && h.hamyFakeText && (
            <>
              <h3>Oma huijausselityksesi</h3>
              <blockquote className="my-explanation">{h.hamyFakeText}</blockquote>
            </>
          )}
          <button
            className="btn btn-secondary"
            onClick={() => {
              setCorrect(h.correctText ?? "")
              setFake(h.hamyFakeText ?? "")
              setEditing(true)
            }}
          >
            Muokkaa
          </button>
        </div>
      ) : (
        <form className="stack-small" onSubmit={save}>
          <label className="field">
            <span>Oikea vastaus</span>
            <textarea
              className="input"
              rows={3}
              value={correct}
              maxLength={LIMITS.explanationLength}
              onChange={(e) => {
                setCorrect(e.target.value)
                drafts.set(correctKey, e.target.value)
              }}
            />
          </label>
          {settings.hamyFake && (
            <label className="field">
              <span>Oma huijausselityksesi (vapaaehtoinen)</span>
              <textarea
                className="input"
                rows={3}
                value={fake}
                maxLength={LIMITS.explanationLength}
                onChange={(e) => {
                  setFake(e.target.value)
                  drafts.set(fakeKey, e.target.value)
                }}
              />
            </label>
          )}
          <button className="btn btn-primary" type="submit" disabled={busy || !correct.trim()}>
            {saved ? "Tallenna muutos" : "Tallenna"}
          </button>
          {saved && (
            <button type="button" className="link-button" onClick={() => setEditing(false)}>
              Peruuta
            </button>
          )}
        </form>
      )}

      <div>
        <h3>
          Selityksiä {h.submittedIds.length}/{h.expectedIds.length}
        </h3>
        <div className="chips">
          {h.expectedIds.map((id) => {
            const p = view.players.find((x) => x.id === id)
            return (
              <span key={id} className={`chip ${submitted.has(id) ? "chip-on" : "chip-waiting"}`}>
                {submitted.has(id) ? "✓ " : ""}
                {p?.name}
                {p && !p.connected && <span className="offline-dot" title="Ei yhteyttä" />}
              </span>
            )
          })}
          {h.expectedIds.length === 0 && <span className="muted">Muita pelaajia ei ole vielä liittynyt.</span>}
        </div>
      </div>

      <button className={`btn btn-block ${saved && !editing ? "btn-primary" : "btn-secondary"}`} disabled={!saved || editing} onClick={close}>
        Sulje selitykset
      </button>
      {(!saved || editing) && (
        <p className="muted small center">{saved ? "Tallenna muutos ennen kuin suljet selitykset." : "Tallenna oikea vastaus ennen kuin suljet selitykset."}</p>
      )}
    </section>
  )
}

export function HamyChecking({ view }: { view: RoomView }) {
  const act = useAction()
  const h = view.hamy!
  const marked = new Set(h.correctWriterIds)
  // Cancelling starts a new round with the room's latest settings.
  const wordList = view.settings.wordList
  const order = { correct: 0, hamyFake: 1, player: 2 }
  const explanations = [...h.explanations].sort((a, b) => order[a.kind] - order[b.kind])

  return (
    <section className="panel stack">
      <h2>Tarkista selitykset</h2>
      <p className="muted">
        Merkitse oikeat ja melkein oikeat vastaukset. Ole mieluummin antelias kuin tiukka. Tarkista myös, onko kahdella
        sama selitys.
      </p>
      <ul className="explanations">
        {explanations.map((e) => {
          const isMarked = e.kind === "player" && marked.has(e.authorId)
          return (
            <li key={e.id} className={`explanation${e.kind === "correct" ? " explanation-correct" : ""}${isMarked ? " explanation-marked" : ""}`}>
              <div className="explanation-head">
                <span className="explanation-author">{explanationLabel(view, e)}</span>
                {e.kind === "player" && (
                  <button
                    className={`toggle-chip${isMarked ? " on" : ""}`}
                    aria-pressed={isMarked}
                    onClick={() => act({ type: "toggleCorrect", explanationId: e.id })}
                  >
                    {isMarked ? "✓ Oikein" : "Oikein?"}
                  </button>
                )}
              </div>
              <p className="explanation-text">{e.text}</p>
            </li>
          )
        })}
      </ul>

      {marked.size === 1 && (
        <p className="info">{nameOf(view, [...marked][0])} saa 2 pistettä eikä arvaa tällä kierroksella. Hänen selitystään ei lueta.</p>
      )}
      {marked.size >= 2 && (
        <p className="info">Useampi oikea vastaus: kierros keskeytetään. Oikein vastanneet saavat 2 pistettä ja {wordList ? "saat uuden sanan" : "nostat uuden kortin"}.</p>
      )}

      {marked.size >= 2 ? (
        <button className="btn btn-primary btn-block" onClick={() => act({ type: "cancelRound", reason: "multipleCorrect" })}>
          {wordList ? "Keskeytä kierros ja vaihda sana" : "Keskeytä kierros ja nosta uusi kortti"}
        </button>
      ) : (
        <button className="btn btn-primary btn-block" onClick={() => act({ type: "startReading" })}>
          Jatka lukemaan
        </button>
      )}
      <button
        className="btn btn-secondary btn-block"
        onClick={() =>
          act(
            { type: "cancelRound", reason: "duplicates" },
            {
              message:
                "Keskeytetäänkö kierros samanlaisten selitysten takia? " +
                (wordList ? "Saat uuden sanan." : "Nostat uuden kortin.") +
                (marked.size > 0 ? " Oikein vastanneet saavat silti pisteensä." : ""),
              confirmLabel: "Keskeytä kierros",
            },
          )
        }
      >
        Samanlaiset selitykset
      </button>
    </section>
  )
}

export function HamyReading({ view, scoring }: { view: RoomView; scoring: boolean }) {
  const act = useAction()
  const h = view.hamy!
  return (
    <section className="panel stack">
      <h2>Lue selitykset ääneen</h2>
      {!scoring && <p className="muted">Lue selitykset numeroineen.</p>}
      <ol className="explanations numbered">
        {h.explanations.map((e, i) => (
          <li key={e.id} className={`explanation${e.kind === "correct" ? " explanation-correct" : ""}`}>
            <div className="explanation-head">
              <span className="explanation-number">{i + 1}</span>
              {scoring ? (
                e.kind === "correct" && <span className="tag">✓ oikea</span>
              ) : (
                <span className="explanation-author">{explanationLabel(view, e)}</span>
              )}
            </div>
            <p className="explanation-text">{e.text}</p>
          </li>
        ))}
      </ol>
      {scoring ? (
        <button className="btn btn-primary btn-block" onClick={() => act({ type: "startGuessing" })}>
          Kirjaa arvaukset
        </button>
      ) : (
        <button className="btn btn-primary btn-block" onClick={() => act({ type: "endRound" })}>
          Päätä kierros
        </button>
      )}
    </section>
  )
}

export function HamyGuessing({ view }: { view: RoomView }) {
  const act = useAction()
  const h = view.hamy!
  const unassigned = h.guesserIds.filter((id) => !h.guesses[id])

  return (
    <section className="panel stack">
      <h2>Kirjaa arvaukset</h2>
      <p className="muted">Napauta pelaajan nimeä sen selityksen kohdalla, jota hän arvasi.</p>
      <ol className="explanations numbered">
        {h.explanations.map((e, i) => (
          <li key={e.id} className={`explanation${e.kind === "correct" ? " explanation-correct" : ""}`}>
            <div className="explanation-head">
              <span className="explanation-number">{i + 1}</span>
              {e.kind === "correct" && <span className="tag">✓ oikea</span>}
              {e.kind === "hamyFake" && <span className="tag">oma huijauksesi</span>}
            </div>
            <p className="explanation-text">{e.text}</p>
            <div className="chips">
              {h.guesserIds.map((id) => {
                const here = h.guesses[id] === e.id
                const elsewhere = !!h.guesses[id] && !here
                return (
                  <button
                    key={id}
                    className={`chip chip-button${here ? " chip-on" : ""}${elsewhere ? " chip-dim" : ""}`}
                    aria-pressed={here}
                    onClick={() => act({ type: "setGuess", playerId: id, explanationId: here ? null : e.id })}
                  >
                    {nameOf(view, id)}
                  </button>
                )
              })}
            </div>
          </li>
        ))}
      </ol>
      <div className="sticky-footer">
        <span className="muted">
          {unassigned.length > 0 ? `Arvaamatta: ${unassigned.map((id) => nameOf(view, id)).join(", ")}` : "Kaikki arvasivat"}
        </span>
        <button
          className="btn btn-primary"
          onClick={() =>
            act(
              { type: "startScoring" },
              unassigned.length > 0
                ? {
                    message: `${unassigned.map((id) => nameOf(view, id)).join(", ")} ei ole arvannut. Jatketaanko pisteisiin silti?`,
                    confirmLabel: "Jatka",
                  }
                : undefined,
            )
          }
        >
          Jatka pisteisiin
        </button>
      </div>
    </section>
  )
}

export function HamyScoring({ view }: { view: RoomView }) {
  const act = useAction()
  const h = view.hamy!
  const preview = h.preview ?? []
  const funniestOptions = h.explanations.filter((e) => e.kind !== "correct")
  const funniest = new Set(h.funniestIds)

  return (
    <section className="panel stack">
      <h2>Kierroksen pisteet</h2>
      <p className="muted">Tarkista pisteet. Voit korjata niitä tarvittaessa.</p>
      <ul className="score-rows">
        {preview.map((entry) => {
          const reasons = entry.reasons.filter((r) => r.type !== "adjustment")
          const adjustment = h.adjustments[entry.playerId] ?? 0
          return (
            <li key={entry.playerId} className="score-row">
              <div className="score-row-main">
                <span className="score-row-name">
                  {nameOf(view, entry.playerId)}
                  {entry.playerId === view.hamyId && <span className="badge badge-hamy small">Hämy</span>}
                </span>
                <span className="muted small">
                  {reasons.length ? reasons.map((r) => describeReason(r, (id) => nameOf(view, id))).join(", ") : "ei pisteitä"}
                  {adjustment !== 0 && `, korjaus ${adjustment > 0 ? "+" : "−"}${Math.abs(adjustment)}`}
                </span>
              </div>
              <div className="stepper">
                <button className="icon-button" aria-label="Vähennä" onClick={() => act({ type: "adjust", playerId: entry.playerId, delta: -1 })}>
                  −
                </button>
                <span className="stepper-value">{entry.points > 0 ? `+${entry.points}` : entry.points}</span>
                <button className="icon-button" aria-label="Lisää" onClick={() => act({ type: "adjust", playerId: entry.playerId, delta: 1 })}>
                  +
                </button>
              </div>
            </li>
          )
        })}
      </ul>

      {view.roundSettings?.funniestVote && funniestOptions.length > 0 && (
        <div className="stack-small">
          <h3>Hauskin selitys (vapaaehtoinen)</h3>
          <p className="muted small">Äänestäkää pöydässä. Voittaja saa +1. Tasatilanteessa voit valita useamman.</p>
          <ul className="explanations">
            {funniestOptions.map((e) => (
              <li key={e.id} className={`explanation${funniest.has(e.id) ? " explanation-marked" : ""}`}>
                <div className="explanation-head">
                  <span className="explanation-author">{e.kind === "hamyFake" ? "Oma huijauksesi" : nameOf(view, e.authorId)}</span>
                  <button
                    className={`toggle-chip${funniest.has(e.id) ? " on" : ""}`}
                    aria-pressed={funniest.has(e.id)}
                    onClick={() => act({ type: "toggleFunniest", explanationId: e.id })}
                  >
                    {funniest.has(e.id) ? "★ Hauskin" : "Hauskin?"}
                  </button>
                </div>
                <p className="explanation-text">{e.text}</p>
              </li>
            ))}
          </ul>
        </div>
      )}

      <button className="btn btn-primary btn-block" onClick={() => act({ type: "confirmScores" })}>
        Vahvista pisteet
      </button>
      <button className="link-button" onClick={() => act({ type: "backToGuessing" })}>
        ← Takaisin arvauksiin
      </button>
    </section>
  )
}
