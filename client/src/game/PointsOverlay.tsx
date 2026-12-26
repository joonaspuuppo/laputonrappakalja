import { useEffect, useRef } from "react"
import { describeReason, type ScoreEntry } from "../../../shared/scoring"
import { celebrate } from "./celebrate"

/** The personal "+3" animation shown when the hämy confirms points. */
export default function PointsOverlay({ entry, name, onDone }: { entry: ScoreEntry; name: (playerId: string) => string; onDone: () => void }) {
  const scored = entry.points > 0
  const done = useRef(onDone)
  done.current = onDone

  // Runs once per overlay (the parent remounts it per result).
  useEffect(() => {
    if (scored) celebrate()
    const timer = setTimeout(() => done.current(), scored ? 3000 : 2000)
    return () => clearTimeout(timer)
  }, [scored])

  return (
    <div className="points-overlay" onClick={onDone} role="status">
      {scored ? (
        <div className="points-pop">
          <div className="points-value">+{entry.points}</div>
          <div className="points-reasons">{entry.reasons.map((r) => describeReason(r, name)).join(", ")}</div>
        </div>
      ) : (
        <div className="points-pop points-zero">
          <div className="points-none">{entry.points < 0 ? `${entry.points} pistettä` : "Ei pisteitä tällä kierroksella"}</div>
        </div>
      )}
    </div>
  )
}
