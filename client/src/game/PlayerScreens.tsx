import { useState } from "react"
import { LIMITS, type RoomView } from "../../../shared/protocol"
import { useToast } from "../components/Toasts"
import { drafts } from "../storage"
import { nameOf, useAction } from "./util"

export function ExplainerWriting({ view }: { view: RoomView }) {
  const act = useAction()
  const toast = useToast()
  const draftKey = `${view.code}:${view.roundId}:mine`
  const [editing, setEditing] = useState(view.mySubmission === null)
  const [text, setText] = useState(() => view.mySubmission ?? drafts.get(draftKey))
  const [busy, setBusy] = useState(false)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true)
    const ok = await act({ type: "submit", text })
    setBusy(false)
    if (ok) {
      setEditing(false)
      drafts.set(draftKey, "")
      toast("Selitys lähetetty!")
    }
  }

  const word = view.word !== null && (
    <div className="word-card">
      <div className="roll-label">Selitettävä sana</div>
      <div className="word-card-text">{view.word}</div>
    </div>
  )

  if (!editing && view.mySubmission !== null) {
    return (
      <section className="panel stack">
        {word}
        <h2>Selityksesi on lähetetty ✓</h2>
        <blockquote className="my-explanation">{view.mySubmission}</blockquote>
        <p className="muted small">Voit muokata selitystä, kunnes hämy sulkee selitykset.</p>
        <button
          className="btn btn-secondary"
          onClick={() => {
            setText(view.mySubmission ?? "")
            setEditing(true)
          }}
        >
          Muokkaa
        </button>
      </section>
    )
  }

  return (
    <section className="panel stack">
      {word}
      <h2>Kirjoita selityksesi</h2>
      <p className="muted">
        {view.word === null && `Hämy ${nameOf(view, view.hamyId)} lukee sanan ääneen. `}Keksi uskottava selitys, tai kirjoita oikea, jos tiedät sen!
      </p>
      <form className="stack" onSubmit={submit}>
        <textarea
          className="input"
          rows={4}
          value={text}
          maxLength={LIMITS.explanationLength}
          placeholder="Kirjoita selityksesi tähän…"
          onChange={(e) => {
            setText(e.target.value)
            drafts.set(draftKey, e.target.value)
          }}
          autoFocus
        />
        <button className="btn btn-primary btn-block" type="submit" disabled={busy || !text.trim()}>
          {view.mySubmission !== null ? "Tallenna muutos" : "Lähetä"}
        </button>
        {view.mySubmission !== null && (
          <button type="button" className="link-button" onClick={() => setEditing(false)}>
            Peruuta
          </button>
        )}
      </form>
    </section>
  )
}

function waitingMessage(view: RoomView, scoring: boolean): { title: string; text?: string } {
  const hamy = nameOf(view, view.hamyId)
  // Revealed once the hämy has finished checking, so marks can still be changed quietly.
  if (view.iAmCorrectWriter && (view.phase === "reading" || view.phase === "guessing" || view.phase === "scoring")) {
    return { title: "Oikea vastaus!", text: "Selityksesi hyväksyttiin oikeaksi. Saat 2 pistettä etkä arvaa tällä kierroksella." }
  }
  switch (view.phase) {
    case "idle":
      return { title: `Odotetaan, että ${hamy} aloittaa kierroksen…` }
    case "checking":
      return { title: "Hämy tarkistaa selityksiä", text: "Pidä pokerinaama!" }
    case "reading":
      return scoring
        ? { title: "Hämy lukee selitykset", text: "Kuuntele tarkasti ja painele numerot mieleen. Arvaukset sanotaan ääneen." }
        : { title: "Hämy lukee selitykset", text: "Kuuntele tarkasti!" }
    case "guessing":
      return { title: "Arvausten aika", text: "Kerro ääneen, minkä selityksen uskot olevan oikea. Hämyn vasemmalla puolella istuva aloittaa." }
    case "scoring":
      return { title: "Hämy laskee pisteitä" }
    default:
      return { title: "Odotetaan…" }
  }
}

export function Waiting({ view, scoring }: { view: RoomView; scoring: boolean }) {
  const act = useAction()
  const { title, text } = waitingMessage(view, scoring)
  const hamy = nameOf(view, view.hamyId)
  return (
    <section className="panel center stack waiting">
      <h2>{title}</h2>
      {text && <p className="muted">{text}</p>}
      {view.hamyAway && (
        <div className="stack-small">
          <p className="info">Hämy {hamy} ei ole paikalla.</p>
          <button
            className="btn btn-secondary"
            onClick={() =>
              act(
                { type: "skipTurn" },
                { message: `Ohitetaanko hämyn ${hamy} vuoro? Kierros hylätään ja vuoro siirtyy seuraavalle.`, confirmLabel: "Ohita vuoro" },
              )
            }
          >
            Ohita hämyn vuoro
          </button>
        </div>
      )}
    </section>
  )
}
