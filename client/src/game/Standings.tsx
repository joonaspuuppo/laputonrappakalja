import type { RoomView } from "../../../shared/protocol"
import { standings } from "./util"

export default function Standings({ view, highlight = [] }: { view: RoomView; highlight?: string[] }) {
  const list = standings(view.players).filter((p) => !p.left || p.score > 0)
  let rank = 0
  let prevScore: number | null = null
  return (
    <ol className="standings">
      {list.map((p, i) => {
        if (p.score !== prevScore) rank = i + 1
        prevScore = p.score
        return (
          <li key={p.id} className={`standing${p.left ? " standing-left" : ""}${highlight.includes(p.id) ? " standing-highlight" : ""}`}>
            <span className="standing-rank">{rank}.</span>
            <span className="standing-name">
              {p.name}
              {p.id === view.hamyId && view.phase !== "gameOver" && <span className="badge badge-hamy small">Hämy</span>}
              {p.id === view.me && <span className="muted small"> (sinä)</span>}
            </span>
            <span className="standing-score">{p.score}</span>
          </li>
        )
      })}
    </ol>
  )
}
