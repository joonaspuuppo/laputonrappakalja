import type { RoomView, RoundResultView } from "../../../shared/protocol"
import { describeReason } from "../../../shared/scoring"
import { nameOf } from "./util"

const LABELS = { correct: "Oikea vastaus", hamyFake: "Huijausselitys", player: "Selitys" } as const

export default function RoundSummary({ view, result, onDismiss }: { view: RoomView; result: RoundResultView; onDismiss: () => void }) {
  const entries = [...result.entries].sort((a, b) => b.points - a.points)
  return (
    <section className="card round-summary">
      <div className="card-header">
        <h2>Kierroksen pisteet</h2>
        <button className="icon-button" onClick={onDismiss} aria-label="Sulje yhteenveto">
          ✕
        </button>
      </div>
      <ul className="summary-list">
        {entries.map((e) => (
          <li key={e.playerId} className={e.playerId === view.me ? "me" : undefined}>
            <span className="summary-name">
              {nameOf(view, e.playerId)}
              <span className={`badge small${e.playerId === result.hamyId ? " badge-hamy" : ""}`}>
                {e.playerId === result.hamyId ? "Hämy" : "Selittäjä"}
              </span>
            </span>
            <span className="summary-reasons muted small">{e.reasons.map((r) => describeReason(r, (id) => nameOf(view, id))).join(", ")}</span>
            {e.playerId === result.hamyId && result.word !== null && (
              <span className="summary-explanation small">
                <span className="summary-explanation-label">Selitettävä sana:</span> {result.word}
              </span>
            )}
            {result.explanations
              .filter((x) => x.authorId === e.playerId)
              .map((x) => (
                <span key={x.kind} className="summary-explanation small">
                  <span className="summary-explanation-label">{LABELS[x.kind]}:</span> {x.text}
                </span>
              ))}
            <span className={`summary-points${e.points > 0 ? " positive" : ""}`}>{e.points > 0 ? `+${e.points}` : e.points}</span>
          </li>
        ))}
      </ul>
    </section>
  )
}
