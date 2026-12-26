import { useEffect, useState } from "react"
import type { RoomView } from "../../../shared/protocol"
import type { ScoreEntry } from "../../../shared/scoring"
import { REPLAY_EVENT } from "../debug/events"
import { storage } from "../storage"
import Drawer, { Invite } from "./Drawer"
import { GameOverScreen, WinnerScreen } from "./EndScreens"
import { HamyChecking, HamyGuessing, HamyIdle, HamyReading, HamyScoring, HamyWriting } from "./HamyScreens"
import { ExplainerWriting, Waiting } from "./PlayerScreens"
import PointsOverlay from "./PointsOverlay"
import RoundSummary from "./RoundSummary"
import { nameOf } from "./util"

interface Props {
  view: RoomView
  connected: boolean
  /** Show the invite card first (right after creating the room). */
  justCreated: boolean
  onLeave: () => void
}

export default function Game({ view, connected, justCreated, onLeave }: Props) {
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [showInvite, setShowInvite] = useState(justCreated)
  const [overlay, setOverlay] = useState<{ entry: ScoreEntry; key: number } | null>(null)
  const [dismissedSummary, setDismissedSummary] = useState(0)
  const me = view.players.find((p) => p.id === view.me)
  const isHamy = view.me === view.hamyId
  const scoring = view.roundSettings?.scoring ?? view.settings.scoring

  // Show the points animation once per round result on this device.
  const result = view.lastResult
  useEffect(() => {
    if (!result || result.id <= storage.seenResult(view.code)) return
    storage.markResultSeen(view.code, result.id)
    const mine = result.entries.find((e) => e.playerId === view.me)
    if (result.cancelled && !(mine && mine.points > 0)) return
    if (!mine) return
    setOverlay({ entry: mine, key: result.id })
  }, [result, view.code, view.me])

  // Dev-only: the debug menu can replay the points animation for the latest result.
  useEffect(() => {
    if (!import.meta.env.DEV) return
    const replay = () => {
      const mine = result?.entries.find((e) => e.playerId === view.me)
      if (mine) setOverlay({ entry: mine, key: Date.now() })
    }
    window.addEventListener(REPLAY_EVENT, replay)
    return () => window.removeEventListener(REPLAY_EVENT, replay)
  }, [result, view.me])

  const showSummary = view.phase === "idle" && result && !result.cancelled && dismissedSummary !== result.id

  return (
    <div className="game">
      {!connected && <div className="banner">Yhteys katkesi. Yhdistetään uudelleen…</div>}
      <header className="game-header">
        <div className="who">
          <span className="who-name">{me?.name}</span>
          <span className={`badge${isHamy ? " badge-hamy" : ""}`}>{isHamy ? "Hämy" : "Selittäjä"}</span>
          {view.settings.scoring && me && <span className="who-score">{me.score} p</span>}
        </div>
        <button className="icon-button menu-button" onClick={() => setDrawerOpen(true)} aria-label="Valikko">
          <span />
          <span />
          <span />
        </button>
      </header>

      <main className="game-main">
        {showInvite && (
          <section className="card">
            <div className="card-header">
              <h2>Kutsu pelaajat</h2>
              <button className="icon-button" onClick={() => setShowInvite(false)} aria-label="Sulje kutsu">
                ✕
              </button>
            </div>
            <p className="muted small">Jaa koodi, linkki tai QR-koodi. Löydät nämä myöhemmin valikosta.</p>
            <Invite code={view.code} />
            <button className="btn btn-primary btn-block" onClick={() => setShowInvite(false)}>
              Valmis
            </button>
          </section>
        )}
        {showSummary && <RoundSummary view={view} result={result} onDismiss={() => setDismissedSummary(result.id)} />}
        <PhaseContent view={view} isHamy={isHamy} scoring={scoring} />
      </main>

      {overlay && <PointsOverlay key={overlay.key} entry={overlay.entry} name={(id) => nameOf(view, id)} onDone={() => setOverlay(null)} />}
      <Drawer view={view} open={drawerOpen} onClose={() => setDrawerOpen(false)} onLeave={onLeave} />
    </div>
  )
}

function PhaseContent({ view, isHamy, scoring }: { view: RoomView; isHamy: boolean; scoring: boolean }) {
  switch (view.phase) {
    case "winner":
      return <WinnerScreen view={view} />
    case "gameOver":
      return <GameOverScreen view={view} />
  }
  if (!isHamy) {
    if (view.phase === "writing") return <ExplainerWriting key={view.roundId} view={view} />
    return <Waiting view={view} scoring={scoring} />
  }
  switch (view.phase) {
    case "idle":
      return <HamyIdle view={view} />
    case "writing":
      // A newly drawn word starts over with fresh inputs.
      return <HamyWriting key={`${view.roundId}:${view.hamy?.suggestion?.word ?? ""}`} view={view} />
    case "checking":
      return <HamyChecking view={view} />
    case "reading":
      return <HamyReading view={view} scoring={scoring} />
    case "guessing":
      return <HamyGuessing view={view} />
    case "scoring":
      return <HamyScoring view={view} />
  }
}
