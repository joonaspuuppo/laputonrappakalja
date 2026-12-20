/** Counts events per key in a sliding window and blocks keys that exceed the limit. */
export class RateLimiter {
  private events = new Map<string, number[]>()

  constructor(
    private readonly limit: number,
    private readonly windowMs: number,
  ) {}

  private recent(key: string, now: number): number[] {
    const list = (this.events.get(key) ?? []).filter((t) => now - t < this.windowMs)
    if (list.length) this.events.set(key, list)
    else this.events.delete(key)
    return list
  }

  isBlocked(key: string, now = Date.now()): boolean {
    return this.recent(key, now).length >= this.limit
  }

  record(key: string, now = Date.now()) {
    this.events.set(key, [...this.recent(key, now), now])
  }

  prune(now = Date.now()) {
    for (const key of [...this.events.keys()]) this.recent(key, now)
  }
}
