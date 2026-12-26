// Dev-only debug menu. Loaded lazily and only when import.meta.env.DEV is true,
// so none of this ends up in the production bundle.

import { useEffect, useRef, useState } from "react"
import type { DebugScenarioInfo, RoomView } from "../../../shared/protocol"
import { useToast } from "../components/Toasts"
import { request } from "../socket"
import { storage } from "../storage"
import { REPLAY_EVENT } from "./events"


interface Props {
  view: RoomView | null
  /** A scenario was loaded: the server has already attached this socket to the room. */
  onLoaded: (code: string, token: string) => void
  /** Switch this tab to another player in the room. */
  onSwitch: (code: string, token: string) => void
}

export default function DebugMenu({ view, onLoaded, onSwitch }: Props) {
  const toast = useToast()
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLDivElement>(null)

  // Close when tapping anywhere outside the menu and its toggle.
  useEffect(() => {
    if (!open) return
    const onDown = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener("pointerdown", onDown)
    return () => document.removeEventListener("pointerdown", onDown)
  }, [open])
  const [scenarios, setScenarios] = useState<DebugScenarioInfo[] | null>(null)

  // Fetched on every open, so the list follows server restarts with changed scenarios.
  useEffect(() => {
    if (!open) return
    request("debug:scenarios", null).then((res) => {
      if (res.ok) setScenarios(res.scenarios)
      else toast(`Debug tools unavailable: ${res.error}. Is the server running with --debug (npm run dev)?`, true)
    })
  }, [open, toast])

  const load = async (id: string) => {
    const res = await request("debug:load", { id })
    if (!res.ok) return toast(res.error, true)
    // Only scenarios meant to show the points animation play it on load.
    storage.markResultSeen(res.code, res.seenResultId)
    onLoaded(res.code, res.token)
    setOpen(false)
  }

  const tokenFor = async (playerId: string): Promise<string | null> => {
    if (!view) return null
    const res = await request("debug:become", { code: view.code, playerId })
    if (!res.ok) {
      toast(res.error, true)
      return null
    }
    return res.token
  }

  const become = async (playerId: string) => {
    const token = await tokenFor(playerId)
    if (token && view) {
      onSwitch(view.code, token)
      setOpen(false)
    }
  }

  const openTab = async (playerId: string) => {
    const token = await tokenFor(playerId)
    if (token && view) window.open(`/r/${view.code}?devToken=${encodeURIComponent(token)}`, "_blank")
  }

  const replay = () => {
    if (!view?.lastResult) return toast("No round result to replay yet.", true)
    window.dispatchEvent(new Event(REPLAY_EVENT))
    setOpen(false)
  }

  return (
    <div ref={root}>
      <button className="debug-toggle" onClick={() => setOpen(!open)} aria-label="Debug menu" title="Debug menu (dev only)">
        🐞
      </button>
      {open && (
        <div className="debug-panel" role="dialog" aria-label="Debug menu">
          <div className="debug-header">
            <strong>Debug</strong>
            <button className="icon-button" onClick={() => setOpen(false)} aria-label="Close debug menu">
              ✕
            </button>
          </div>

          {view && (
            <section>
              <h4>
                Room <span className="code">{view.code}</span>
              </h4>
              <p className="debug-hint">Play as another player. "Tab" opens them in a new tab, so you can watch several at once.</p>
              <ul className="debug-players">
                {view.players
                  .filter((p) => !p.left)
                  .map((p) => (
                    <li key={p.id} className={p.id === view.me ? "current" : undefined}>
                      <button className="debug-link" onClick={() => become(p.id)} disabled={p.id === view.me}>
                        {p.name}
                        {p.id === view.hamyId ? " (hämy)" : ""}
                        {p.id === view.me ? " ← you" : ""}
                      </button>
                      <button className="debug-small" onClick={() => openTab(p.id)}>
                        Tab
                      </button>
                    </li>
                  ))}
              </ul>
              <button className="debug-small" onClick={replay}>
                Replay points animation
              </button>
            </section>
          )}

          <section>
            <h4>Load scenario</h4>
            {!scenarios && <p className="debug-hint">Loading…</p>}
            <ul className="debug-scenarios">
              {scenarios?.map((s) => (
                <li key={s.id}>
                  <button className="debug-link" onClick={() => load(s.id)}>
                    <strong>{s.title}</strong>
                    <span>{s.description}</span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        </div>
      )}
    </div>
  )
}
