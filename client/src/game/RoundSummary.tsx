import type { RoomView, RoundResultView } from "../../../shared/protocol"
import { describeReason } from "../../../shared/scoring"
import { nameOf } from "./util"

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
            <span className="summary-name">{nameOf(view, e.playerId)}</span>
            <span className="summary-reasons muted small">{e.reasons.map(describeReason).join(", ")}</span>
            <span className={`summary-points${e.points > 0 ? " positive" : ""}`}>{e.points > 0 ? `+${e.points}` : e.points}</span>
          </li>
        ))}
      </ul>
    </section>
  )
}
