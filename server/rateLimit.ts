/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

/** Small in-memory limiters (single instance). No external dependencies. */

export interface LimitDecision {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

/** Sliding-window limiter keyed by an arbitrary string (usually the client IP). */
export class SlidingWindowLimiter {
  private hits = new Map<string, number[]>();
  private lastSweep = 0;

  constructor(
    private readonly limit: number,
    private readonly windowMs: number,
    private readonly maxKeys = 10000
  ) {}

  hit(key: string, now: number = Date.now()): LimitDecision {
    this.sweep(now);

    const cutoff = now - this.windowMs;
    const recent = (this.hits.get(key) ?? []).filter((t) => t > cutoff);

    if (recent.length >= this.limit) {
      this.hits.set(key, recent);
      const retryAfterSeconds = Math.max(1, Math.ceil((recent[0] + this.windowMs - now) / 1000));
      return { allowed: false, remaining: 0, retryAfterSeconds };
    }

    recent.push(now);
    this.hits.set(key, recent);
    return { allowed: true, remaining: this.limit - recent.length, retryAfterSeconds: 0 };
  }

  /** Drop stale keys now and then so memory stays bounded. */
  private sweep(now: number): void {
    if (now - this.lastSweep < this.windowMs && this.hits.size < this.maxKeys) return;
    this.lastSweep = now;
    const cutoff = now - this.windowMs;
    for (const [key, times] of this.hits) {
      if (times.length === 0 || times[times.length - 1] <= cutoff) this.hits.delete(key);
    }
    if (this.hits.size >= this.maxKeys) this.hits.clear(); // last-resort protection
  }
}

/** Global cap on paid API calls per rolling hour, protecting the Gemini quota. */
export class HourlyBudget {
  private stamps: number[] = [];

  constructor(private readonly maxPerHour: number) {}

  tryConsume(now: number = Date.now()): boolean {
    const cutoff = now - 3_600_000;
    this.stamps = this.stamps.filter((t) => t > cutoff);
    if (this.stamps.length >= this.maxPerHour) return false;
    this.stamps.push(now);
    return true;
  }

  get used(): number {
    return this.stamps.length;
  }
}
