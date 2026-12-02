// Sliding-window rate limit per client, in memory (HANDOFF §7.5). Each Worker isolate keeps its own map, so the limit
// is approximate; that is enough to protect the free tiers during a class demo.

export class RateLimiter {
  private readonly windowMs: number;
  private readonly hits = new Map<string, number[]>();

  constructor(windowMs: number) {
    this.windowMs = windowMs;
  }

  /** Records a request and says whether it is within `limit` requests per window. */
  allow(key: string, limit: number, now: number): boolean {
    const since = now - this.windowMs;
    const recent = (this.hits.get(key) ?? []).filter((t) => t > since);
    if (recent.length >= limit) {
      this.hits.set(key, recent);
      return false;
    }
    recent.push(now);
    this.hits.set(key, recent);
    if (this.hits.size > 5000) this.prune(since);
    return true;
  }

  private prune(since: number) {
    for (const [key, times] of this.hits) {
      if (times.every((t) => t <= since)) this.hits.delete(key);
    }
  }
}
