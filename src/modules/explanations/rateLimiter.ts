interface RateLimitEntry {
  count: number;
  windowStart: number;
}

// Rate limit dem so lan goi LLM (khong tinh cache hit) trong 1 cua so thoi gian, theo tung key (userId).
// In-memory la du cho v1 (khong dung Mongo/Redis) - xem GR trong requirement.
export class RateLimiter {
  private readonly store = new Map<string, RateLimitEntry>();

  constructor(
    private readonly maxCalls: number,
    private readonly windowMs: number
  ) {}

  // Tra ve true va tru 1 luot neu con quota; false neu da vuot gioi han trong cua so hien tai.
  consume(key: string, now: number = Date.now()): boolean {
    const entry = this.store.get(key);

    if (!entry || now - entry.windowStart >= this.windowMs) {
      this.store.set(key, { count: 1, windowStart: now });
      return true;
    }

    if (entry.count >= this.maxCalls) {
      return false;
    }

    entry.count += 1;
    return true;
  }

  reset(): void {
    this.store.clear();
  }
}

// 30 luot/gio/user (khong tinh cache hit) - FR-7
export const explanationRateLimiter = new RateLimiter(30, 60 * 60 * 1000);
