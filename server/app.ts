import { existsSync } from "node:fs"
import { createServer, type Server as HttpServer } from "node:http"
import path from "node:path"
import express from "express"
import { Server, type Socket } from "socket.io"
import {
  DEFAULT_SETTINGS,
  normalizeCode,
  type Ack,
  type ClientToServer,
  type DebugScenarioInfo,
  type ServerToClient,
} from "../shared/protocol"
import { buildScenario, listScenarios } from "./debug/scenarios"
import { RateLimiter } from "./rateLimit"
import { AWAY_AFTER_MS, GameError, cleanSettings, type Room } from "./room"
import { MemoryRoomStore, type RoomStore } from "./store"

interface SocketData {
  code?: string
  playerId?: string
}

type GameSocket = Socket<ClientToServer, ServerToClient, Record<string, never>, SocketData>

const NOT_FOUND = "Peliä ei löytynyt. Se on ehkä päättynyt."
const TOO_MANY = "Liian monta yritystä. Odota hetki ja yritä uudelleen."

export interface AppOptions {
  /** Directory of the built client, served in production. */
  clientDir?: string
  store?: RoomStore
  /** Enables the dev-only debug events (scenarios, switching player). Never on in production. */
  debug?: boolean
}

export function createApp(options: AppOptions = {}): { httpServer: HttpServer; io: Server; store: RoomStore; stop: () => void } {
  const store = options.store ?? new MemoryRoomStore()
  const debug = !!options.debug && process.env.NODE_ENV !== "production"
  if (debug) console.log("Debug tools enabled")
  const app = express()
  app.disable("x-powered-by")
  app.set("trust proxy", true)
  app.get("/healthz", (_req, res) => {
    res.json({ ok: true })
  })

  const clientDir = options.clientDir
  if (clientDir && existsSync(clientDir)) {
    app.use(express.static(clientDir, { index: false, maxAge: "1h" }))
    // Single-page app: every other route (e.g. /r/KRPTM) gets index.html.
    app.get(/.*/, (_req, res) => {
      res.sendFile(path.join(clientDir, "index.html"))
    })
  }

  const httpServer = createServer(app)
  const io = new Server<ClientToServer, ServerToClient, Record<string, never>, SocketData>(httpServer, {
    serveClient: false,
    pingInterval: 20_000,
    pingTimeout: 20_000,
  })

  // Wrong room codes: 10 per 10 minutes per client. Room creation: 20 per hour per client.
  const wrongCodes = new RateLimiter(10, 10 * 60_000)
  const creations = new RateLimiter(20, 60 * 60_000)

  const broadcast = (room: Room) => {
    const socketIds = io.sockets.adapter.rooms.get(room.code)
    if (!socketIds) return
    for (const id of socketIds) {
      const s = io.sockets.sockets.get(id) as GameSocket | undefined
      if (s?.data.playerId) s.emit("state", room.view(s.data.playerId))
    }
  }

  const detach = (socket: GameSocket) => {
    const { code, playerId } = socket.data
    if (!code || !playerId) return
    socket.leave(code)
    socket.data = {}
    const room = store.get(code)
    if (room) {
      room.disconnect(playerId)
      scheduleAwayCheck(room)
      broadcast(room)
    }
  }

  const attach = (socket: GameSocket, room: Room, playerId: string) => {
    detach(socket)
    socket.data = { code: room.code, playerId }
    socket.join(room.code)
    room.connect(playerId)
    broadcast(room)
  }

  // Players count as away a while after disconnecting; push a fresh view when that happens.
  const scheduleAwayCheck = (room: Room) => {
    setTimeout(() => {
      if (store.get(room.code) === room) broadcast(room)
    }, AWAY_AFTER_MS + 1000).unref()
  }

  const fail = (error: unknown): Ack & { ok: false } => {
    if (error instanceof GameError) return { ok: false, error: error.message }
    console.error(error)
    return { ok: false, error: "Jotain meni pieleen. Yritä uudelleen." }
  }

  io.on("connection", (socket: GameSocket) => {
    const ip =
      (socket.handshake.headers["fly-client-ip"] as string | undefined) ??
      (socket.handshake.headers["x-forwarded-for"] as string | undefined)?.split(",")[0].trim() ??
      socket.handshake.address

    const safeAck = <T>(ack: unknown): ((res: T) => void) => (typeof ack === "function" ? (ack as (res: T) => void) : () => {})

    socket.on("create", (payload, rawAck) => {
      const ack = safeAck<Ack<{ code: string; token: string }>>(rawAck)
      try {
        if (creations.isBlocked(ip)) throw new GameError(TOO_MANY)
        const settings = cleanSettings(payload?.settings ?? {}, DEFAULT_SETTINGS)
        const room = store.create(settings)
        try {
          const { playerId, token } = room.join(payload?.name)
          creations.record(ip)
          attach(socket, room, playerId)
          ack({ ok: true, code: room.code, token })
        } catch (error) {
          store.delete(room.code)
          throw error
        }
      } catch (error) {
        ack(fail(error))
      }
    })

    socket.on("join", (payload, rawAck) => {
      const ack = safeAck<Ack<{ code: string; token: string }>>(rawAck)
      try {
        if (wrongCodes.isBlocked(ip)) throw new GameError(TOO_MANY)
        const room = store.get(normalizeCode(String(payload?.code ?? "")))
        if (!room) {
          wrongCodes.record(ip)
          return ack({ ok: false, error: NOT_FOUND, code: "notFound" })
        }
        const { playerId, token, notice } = room.join(payload?.name)
        attach(socket, room, playerId)
        socket.to(room.code).emit("notice", notice)
        ack({ ok: true, code: room.code, token })
      } catch (error) {
        ack(fail(error))
      }
    })

    socket.on("resume", (payload, rawAck) => {
      const ack = safeAck<Ack>(rawAck)
      try {
        if (wrongCodes.isBlocked(ip)) throw new GameError(TOO_MANY)
        const room = store.get(normalizeCode(String(payload?.code ?? "")))
        if (!room) {
          wrongCodes.record(ip)
          return ack({ ok: false, error: NOT_FOUND, code: "notFound" })
        }
        const playerId = room.playerIdForToken(payload?.token)
        if (!playerId) return ack({ ok: false, error: "Et ole enää mukana tässä pelissä.", code: "invalidToken" })
        attach(socket, room, playerId)
        ack({ ok: true })
      } catch (error) {
        ack(fail(error))
      }
    })

    socket.on("action", (action, rawAck) => {
      const ack = safeAck<Ack>(rawAck)
      const { code, playerId } = socket.data
      const room = code ? store.get(code) : undefined
      if (!room || !playerId) return ack({ ok: false, error: NOT_FOUND, code: "notFound" })
      try {
        const result = room.apply(playerId, action)
        for (const endedId of result.ended ?? []) {
          for (const id of io.sockets.adapter.rooms.get(room.code) ?? []) {
            const s = io.sockets.sockets.get(id) as GameSocket | undefined
            if (s?.data.playerId === endedId) {
              s.leave(room.code)
              s.data = {}
              s.emit("removed")
            }
          }
          room.disconnectAll(endedId)
        }
        if (result.notice) io.to(room.code).emit("notice", result.notice)
        broadcast(room)
        ack({ ok: true })
      } catch (error) {
        ack(fail(error))
      }
    })

    socket.on("disconnect", () => detach(socket))

    if (debug) {
      socket.on("debug:scenarios", (_payload, rawAck) => {
        safeAck<Ack<{ scenarios: DebugScenarioInfo[] }>>(rawAck)({ ok: true, scenarios: listScenarios() })
      })

      socket.on("debug:load", (payload, rawAck) => {
        const ack = safeAck<Ack<{ code: string; token: string; seenResultId: number }>>(rawAck)
        try {
          const built = buildScenario(store, String(payload?.id))
          if (!built) throw new GameError("Unknown scenario.")
          const lastResultId = built.room.view(built.viewerId).lastResult?.id ?? 0
          attach(socket, built.room, built.viewerId)
          ack({
            ok: true,
            code: built.room.code,
            token: built.room.tokenFor(built.viewerId)!,
            seenResultId: built.animate ? 0 : lastResultId,
          })
        } catch (error) {
          ack(fail(error))
        }
      })

      socket.on("debug:become", (payload, rawAck) => {
        const ack = safeAck<Ack<{ token: string }>>(rawAck)
        const room = store.get(normalizeCode(String(payload?.code ?? "")))
        const token = room?.tokenFor(String(payload?.playerId))
        if (!room || !token) return ack({ ok: false, error: "Player not found." })
        ack({ ok: true, token })
      })
    }
  })

  const sweeper = setInterval(() => {
    for (const code of store.sweep()) {
      io.in(code).disconnectSockets(true)
    }
    wrongCodes.prune()
    creations.prune()
  }, 10 * 60_000)
  sweeper.unref()

  return {
    httpServer,
    io,
    store,
    stop: () => {
      clearInterval(sweeper)
      io.close()
    },
  }
}
