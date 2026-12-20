import { useEffect } from "react"
import type { RoomView } from "../../../shared/protocol"
import { celebrate } from "./celebrate"
import Standings from "./Standings"
import { nameOf, useAction } from "./util"

function joinNames(names: string[]): string {
  return names.length <= 1 ? (names[0] ?? "") : `${names.slice(0, -1).join(", ")} ja ${names[names.length - 1]}`
}

export function WinnerScreen({ view }: { view: RoomView }) {
  const act = useAction()
  const canDecide = view.me === view.hamyId || view.hamyAway
  const names = view.winners.map((id) => nameOf(view, id))

  useEffect(() => {
    celebrate(true)
  }, [])

  return (
    <section className="panel center stack winner">
      <div className="trophy" aria-hidden="true">
        🏆
      </div>
      <h1>{joinNames(names)} {names.length > 1 ? "voittivat" : "voitti"}!</h1>
      <Standings view={view} highlight={view.winners} />
      {canDecide ? (
        <div className="stack-small">
          <button className="btn btn-primary btn-block" onClick={() => act({ type: "continueGame" })}>
            Jatka peliä
          </button>
          <button
            className="btn btn-secondary btn-block"
            onClick={() => act({ type: "endGame" }, { message: "Haluatko varmasti lopettaa pelin?", confirmLabel: "Lopeta peli", danger: true })}
          >
            Lopeta peli
          </button>
        </div>
      ) : (
        <p className="muted">Odotetaan, että hämy {nameOf(view, view.hamyId)} päättää, jatketaanko peliä.</p>
      )}
    </section>
  )
}

export function GameOverScreen({ view }: { view: RoomView }) {
  const act = useAction()
  return (
    <section className="panel center stack">
      <h1>Peli päättyi</h1>
      {view.settings.scoring ? <Standings view={view} /> : <p className="muted">Kiitos pelistä!</p>}
      <button
        className="btn btn-primary btn-block"
        onClick={() =>
          act(
            { type: "newGame" },
            { message: "Aloitetaanko uusi peli? Pisteet nollataan, pelaajat ja asetukset säilyvät.", confirmLabel: "Uusi peli" },
          )
        }
      >
        Uusi peli
      </button>
    </section>
  )
}
