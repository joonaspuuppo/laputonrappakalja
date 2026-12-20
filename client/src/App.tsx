import { Suspense, lazy, useCallback, useEffect, useRef, useState } from "react"
import { normalizeCode, type RoomView } from "../../shared/protocol"
import { useToast } from "./components/Toasts"
import Game from "./game/Game"
import CreateForm from "./screens/CreateForm"
import Ended from "./screens/Ended"
import Home from "./screens/Home"
import JoinForm from "./screens/JoinForm"
import { request, socket } from "./socket"
import { storage } from "./storage"

export type Screen =
  | { name: "home" }
  | { name: "create" }
  | { name: "join"; code: string }
  | { name: "ended" }
  | { name: "connecting" }
  | { name: "game" }

function codeFromPath(): string | null {
  const match = window.location.pathname.match(/^\/r\/([A-Za-z]+)\/?$/)
  return match ? normalizeCode(match[1]) : null
}

// Dev-only debug menu, loaded lazily so it's left out of production builds entirely.
const DebugMenu = import.meta.env.DEV ? lazy(() => import("./debug/DebugMenu")) : null

// Dev-only: /r/CODE?devToken=... (from the debug menu's "Tab" button) opens the room as that player.
if (import.meta.env.DEV) {
  const devToken = new URLSearchParams(window.location.search).get("devToken")
  const code = codeFromPath()
  if (devToken && code) {
    storage.saveSession(code, devToken)
    window.history.replaceState(null, "", window.location.pathname)
  }
}

function setPath(path: string) {
  if (window.location.pathname !== path) window.history.pushState(null, "", path)
}

export default function App() {
  const toast = useToast()
  const [screen, setScreen] = useState<Screen>(() => {
    const code = codeFromPath()
    if (!code) return { name: "home" }
    return storage.token(code) ? { name: "connecting" } : { name: "join", code }
  })
  const [view, setView] = useState<RoomView | null>(null)
  const [connected, setConnected] = useState(socket.connected)
  const [justCreated, setJustCreated] = useState(false)
  /** The room this device is currently in, if any. */
  const session = useRef<string | null>(null)
  /** Set when this device chose to leave, so the "removed" event isn't reported as a removal. */
  const leaving = useRef(false)
  const latestState = useRef<RoomView | null>(null)

  /** Marks the device as in a room and shows any state that already arrived for it. */
  const setSession = useCallback((code: string) => {
    session.current = code
    if (latestState.current?.code === code) setView(latestState.current)
  }, [])

  const goHome = useCallback(() => {
    session.current = null
    setView(null)
    setPath("/")
    setScreen({ name: "home" })
  }, [])

  const enterRoom = useCallback((code: string, token: string, created = false) => {
    storage.saveSession(code, token)
    setSession(code)
    setJustCreated(created)
    setPath(`/r/${code}`)
    setScreen({ name: "game" })
  }, [setSession])

  const resume = useCallback(
    async (code: string) => {
      const token = storage.token(code)
      if (!token) {
        setScreen({ name: "join", code })
        return
      }
      const res = await request("resume", { code, token })
      if (res.ok) {
        setSession(code)
        setPath(`/r/${code}`)
        setScreen({ name: "game" })
        return
      }
      session.current = null
      setView(null)
      if (res.code === "notFound") {
        storage.clearSession(code)
        setPath(`/r/${code}`)
        setScreen({ name: "ended" })
      } else if (res.code === "invalidToken") {
        storage.clearSession(code)
        setPath(`/r/${code}`)
        setScreen({ name: "join", code })
      } else {
        toast(res.error, true)
      }
    },
    [toast, setSession],
  )

  useEffect(() => {
    const onConnect = () => {
      setConnected(true)
      // Initial connection, or a reconnect after a dropped connection: (re)attach to the room.
      const code = session.current ?? (screen.name === "connecting" ? codeFromPath() : null)
      if (code) resume(code)
    }
    const onDisconnect = () => setConnected(false)
    const onState = (v: RoomView) => {
      // The server sends the first state before acknowledging a create/join, so keep it until the session is set.
      latestState.current = v
      if (v.code === session.current) setView(v)
    }
    const onNotice = (message: string) => toast(message)
    const onRemoved = () => {
      const code = session.current
      if (code) storage.clearSession(code)
      if (!leaving.current) toast("Sinut poistettiin pelistä.", true)
      leaving.current = false
      goHome()
    }
    // The socket may have connected before this effect ran.
    setConnected(socket.connected)
    socket.on("connect", onConnect)
    socket.on("disconnect", onDisconnect)
    socket.on("state", onState)
    socket.on("notice", onNotice)
    socket.on("removed", onRemoved)
    if (socket.connected && screen.name === "connecting") onConnect()
    return () => {
      socket.off("connect", onConnect)
      socket.off("disconnect", onDisconnect)
      socket.off("state", onState)
      socket.off("notice", onNotice)
      socket.off("removed", onRemoved)
    }
    // Registered once; handlers read the latest session from refs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    const onPop = () => {
      const code = codeFromPath()
      if (!code) {
        if (session.current) setPath(`/r/${session.current}`)
        else setScreen({ name: "home" })
      }
    }
    window.addEventListener("popstate", onPop)
    return () => window.removeEventListener("popstate", onPop)
  }, [])

  const content = renderScreen()
  return (
    <>
      {content}
      {DebugMenu && (
        <Suspense fallback={null}>
          <DebugMenu
            view={screen.name === "game" ? view : null}
            onLoaded={(code, token) => enterRoom(code, token)}
            onSwitch={(code, token) => {
              storage.saveSession(code, token)
              resume(code)
            }}
          />
        </Suspense>
      )}
    </>
  )

  function renderScreen() {
    switch (screen.name) {
      case "home":
        return (
          <Home
            lastCode={storage.lastCode()}
            onCreate={() => setScreen({ name: "create" })}
            onJoin={(code) => setScreen({ name: "join", code })}
            onResume={(code) => {
              setScreen({ name: "connecting" })
              resume(code)
            }}
          />
        )
      case "create":
        return <CreateForm onCreated={(code, token) => enterRoom(code, token, true)} onBack={goHome} />
      case "join":
        return <JoinForm initialCode={screen.code} onJoined={enterRoom} onBack={goHome} />
      case "ended":
        return <Ended onHome={goHome} onCreate={() => setScreen({ name: "create" })} />
      case "connecting":
        return <div className="screen center muted">Yhdistetään peliin…</div>
      case "game":
        if (!view) return <div className="screen center muted">Yhdistetään peliin…</div>
        return (
          <Game
            view={view}
            connected={connected}
            justCreated={justCreated}
            onLeave={() => {
              leaving.current = true
            }}
          />
        )
    }
  }
}
