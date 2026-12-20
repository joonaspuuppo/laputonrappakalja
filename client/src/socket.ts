import { io, type Socket } from "socket.io-client"
import type { Ack, Action, ClientToServer, ServerToClient } from "../../shared/protocol"

export const socket: Socket<ServerToClient, ClientToServer> = io()

const TIMEOUT_MS = 10_000
const NO_CONNECTION: Ack & { ok: false } = { ok: false, error: "Ei yhteyttä palvelimeen. Yritä uudelleen." }

type AckOf<E extends keyof ClientToServer> = Parameters<Parameters<ClientToServer[E]>[1]>[0]

/** Emits an event and resolves with the server's acknowledgement (or a connection error). */
export function request<E extends keyof ClientToServer>(event: E, payload: Parameters<ClientToServer[E]>[0]): Promise<AckOf<E>> {
  return new Promise((resolve) => {
    // Socket.IO's typed emit doesn't handle generic event names well, so call it untyped.
    const emitter = socket.timeout(TIMEOUT_MS) as unknown as {
      emit: (event: string, payload: unknown, cb: (err: Error | null, res: AckOf<E>) => void) => void
    }
    emitter.emit(event, payload, (err, res) => resolve(err ? (NO_CONNECTION as AckOf<E>) : res))
  })
}

export function sendAction(action: Action): Promise<Ack> {
  return request("action", action)
}
