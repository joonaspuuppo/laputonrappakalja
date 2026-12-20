// Per-device storage. Every access is guarded: storage can be unavailable (private mode, blocked site data).

const KEY = "rappakalja"

/**
 * In production, identities live in localStorage so they survive closing the browser.
 * In development they live in sessionStorage instead, so every browser tab is its own player:
 * open a few tabs to play a whole table on one machine.
 */
const persistent = (): Storage => (import.meta.env.DEV ? sessionStorage : localStorage)

interface Stored {
  /** room code -> session token */
  sessions: Record<string, string>
  lastCode: string | null
  /** room code -> id of the last round result this device has seen */
  seenResults: Record<string, number>
  lastName: string
}

const empty: Stored = { sessions: {}, lastCode: null, seenResults: {}, lastName: "" }

function read(): Stored {
  try {
    const raw = persistent().getItem(KEY)
    return raw ? { ...empty, ...JSON.parse(raw) } : { ...empty }
  } catch {
    return { ...empty }
  }
}

function write(update: (s: Stored) => void) {
  try {
    const s = read()
    update(s)
    persistent().setItem(KEY, JSON.stringify(s))
  } catch {
    // Storage unavailable: the app still works, the session just won't survive a refresh.
  }
}

export const storage = {
  token: (code: string): string | null => read().sessions[code] ?? null,
  lastCode: (): string | null => {
    const s = read()
    return s.lastCode && s.sessions[s.lastCode] ? s.lastCode : null
  },
  saveSession: (code: string, token: string) =>
    write((s) => {
      s.sessions[code] = token
      s.lastCode = code
    }),
  clearSession: (code: string) =>
    write((s) => {
      delete s.sessions[code]
      delete s.seenResults[code]
      if (s.lastCode === code) s.lastCode = null
    }),
  seenResult: (code: string): number => read().seenResults[code] ?? 0,
  markResultSeen: (code: string, id: number) =>
    write((s) => {
      s.seenResults[code] = id
    }),
  lastName: (): string => read().lastName,
  saveName: (name: string) =>
    write((s) => {
      s.lastName = name
    }),
}

/** Short-lived drafts (e.g. the hämy's correct answer), kept across refreshes in this tab. */
export const drafts = {
  get: (key: string): string => {
    try {
      return sessionStorage.getItem(`${KEY}:draft:${key}`) ?? ""
    } catch {
      return ""
    }
  },
  set: (key: string, value: string) => {
    try {
      if (value) sessionStorage.setItem(`${KEY}:draft:${key}`, value)
      else sessionStorage.removeItem(`${KEY}:draft:${key}`)
    } catch {
      // ignore
    }
  },
}
