import type { AddressInfo } from "node:net"
import { io as connect, type Socket } from "socket.io-client"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { DEFAULT_SETTINGS, type ClientToServer, type RoomView, type ServerToClient } from "../shared/protocol"
import { createApp } from "./app"

type Client = Socket<ServerToClient, ClientToServer> & { view?: RoomView }

let url = ""
let app: ReturnType<typeof createApp>
const clients: Client[] = []

beforeAll(async () => {
  app = createApp()
  await new Promise<void>((resolve) => app.httpServer.listen(0, resolve))
  url = `http://localhost:${(app.httpServer.address() as AddressInfo).port}`
})

afterAll(() => {
  for (const c of clients) c.disconnect()
  app.stop()
  app.httpServer.close()
})

async function client(): Promise<Client> {
  const c = connect(url, { transports: ["websocket"], forceNew: true }) as Client
  c.on("state", (v) => (c.view = v))
  clients.push(c)
  await new Promise<void>((resolve) => c.on("connect", () => resolve()))
  return c
}

// Untyped emit helper: resolves with the ack.
function call(c: Client, event: string, payload: unknown): Promise<any> {
  return new Promise((resolve) => (c as unknown as { emit: (...a: unknown[]) => void }).emit(event, payload, resolve))
}

const settle = () => new Promise((r) => setTimeout(r, 50))

describe("server over Socket.IO", () => {
  it("creates, joins, plays a round and resumes a session", async () => {
    const hanna = await client()
    const created = await call(hanna, "create", { name: "Hanna", settings: DEFAULT_SETTINGS })
    expect(created.ok).toBe(true)
    expect(created.code).toMatch(/^[BCDFGHJKLMNPQRSTVWXZ]{5}$/)

    const aino = await client()
    const joined = await call(aino, "join", { code: created.code.toLowerCase(), name: "Aino" })
    expect(joined.ok).toBe(true)
    const dup = await call(await client(), "join", { code: created.code, name: "aino" })
    expect(dup.ok).toBe(false)

    expect((await call(hanna, "action", { type: "startRound" })).ok).toBe(true)
    expect((await call(aino, "action", { type: "submit", text: "Vanha mitta" })).ok).toBe(true)
    await settle()
    // The explainer never receives other explanations; the hämy sees who submitted.
    expect(aino.view!.hamy).toBeNull()
    expect(hanna.view!.hamy!.submittedIds).toEqual([aino.view!.me])

    await call(hanna, "action", { type: "submitHamy", correctText: "Lintu", hamyFakeText: "" })
    await call(hanna, "action", { type: "closeSubmissions" })
    await call(hanna, "action", { type: "startReading" })
    await call(hanna, "action", { type: "startGuessing" })
    await settle()
    const correct = hanna.view!.hamy!.explanations.find((e) => e.kind === "correct")!
    await call(hanna, "action", { type: "setGuess", playerId: aino.view!.me, explanationId: correct.id })
    await call(hanna, "action", { type: "startScoring" })
    expect((await call(hanna, "action", { type: "confirmScores" })).ok).toBe(true)
    await settle()
    expect(aino.view!.players.find((p) => p.name === "Aino")!.score).toBe(1)
    expect(aino.view!.hamyId).toBe(aino.view!.me)

    // A new connection with the stored token picks up the same player.
    const again = await client()
    expect((await call(again, "resume", { code: created.code, token: joined.token })).ok).toBe(true)
    await settle()
    expect(again.view!.me).toBe(aino.view!.me)

    const bad = await call(await client(), "resume", { code: "ZZZZZ", token: "x" })
    expect(bad).toMatchObject({ ok: false, code: "notFound" })
  })

  it("ignores debug events unless debug tools are enabled", async () => {
    const c = await client()
    const res = await new Promise((resolve) =>
      (c.timeout(300) as unknown as { emit: (...a: unknown[]) => void }).emit("debug:load", { id: "lobby" }, (err: Error | null) =>
        resolve(err ? "no answer" : "answered"),
      ),
    )
    expect(res).toBe("no answer")
  })

  it("ends the session of a removed player", async () => {
    const a = await client()
    const { code } = await call(a, "create", { name: "A", settings: DEFAULT_SETTINGS })
    const b = await client()
    const { token } = await call(b, "join", { code, name: "B" })
    await settle()
    let removed = false
    b.on("removed", () => (removed = true))
    await call(a, "action", { type: "removePlayer", playerId: b.view!.me })
    await settle()
    expect(removed).toBe(true)
    expect((await call(b, "resume", { code, token })).code).toBe("invalidToken")
  })
})

describe("server debug tools", () => {
  it("loads a scenario and switches player when enabled", async () => {
    const dbg = createApp({ debug: true })
    await new Promise<void>((resolve) => dbg.httpServer.listen(0, resolve))
    const c = connect(`http://localhost:${(dbg.httpServer.address() as AddressInfo).port}`, {
      transports: ["websocket"],
      forceNew: true,
    }) as Client
    c.on("state", (v) => (c.view = v))
    await new Promise<void>((resolve) => c.on("connect", () => resolve()))
    try {
      const list = await call(c, "debug:scenarios", null)
      expect(list.scenarios.length).toBeGreaterThan(5)
      const loaded = await call(c, "debug:load", { id: "scoring" })
      expect(loaded.ok).toBe(true)
      await settle()
      expect(c.view!.phase).toBe("scoring")
      const other = c.view!.players.find((p) => p.id !== c.view!.me)!
      const { token } = await call(c, "debug:become", { code: loaded.code, playerId: other.id })
      expect((await call(c, "resume", { code: loaded.code, token })).ok).toBe(true)
      await settle()
      expect(c.view!.me).toBe(other.id)
    } finally {
      c.disconnect()
      dbg.stop()
      dbg.httpServer.close()
    }
  })
})
