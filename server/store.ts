import { randomInt } from "node:crypto"
import { CODE_ALPHABET, CODE_LENGTH, type RoomSettings } from "../shared/protocol"
import { Room } from "./room"

/** Rooms are deleted after this long without activity. */
export const ROOM_TTL_MS = 12 * 60 * 60 * 1000

/**
 * Where rooms live. In memory for now; kept behind an interface so it can move to
 * persistent storage (e.g. SQLite) later without touching the game logic.
 */
export interface RoomStore {
  create(settings: RoomSettings): Room
  get(code: string): Room | undefined
  delete(code: string): void
  sweep(now?: number): string[]
}

export function generateCode(): string {
  let code = ""
  for (let i = 0; i < CODE_LENGTH; i++) code += CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]
  return code
}

export class MemoryRoomStore implements RoomStore {
  private rooms = new Map<string, Room>()

  create(settings: RoomSettings): Room {
    let code = generateCode()
    while (this.rooms.has(code)) code = generateCode()
    const room = new Room(code, settings)
    this.rooms.set(code, room)
    return room
  }

  get(code: string): Room | undefined {
    return this.rooms.get(code)
  }

  delete(code: string) {
    this.rooms.delete(code)
  }

  /** Deletes expired rooms and returns their codes. */
  sweep(now = Date.now()): string[] {
    const expired: string[] = []
    for (const [code, room] of this.rooms) {
      if (now - room.lastActivity > ROOM_TTL_MS) {
        this.rooms.delete(code)
        expired.push(code)
      }
    }
    return expired
  }

  get size() {
    return this.rooms.size
  }
}
