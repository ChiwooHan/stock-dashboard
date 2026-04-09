/**
 * Simple in-memory TTL cache for expensive provider calls.
 *
 * Usage:
 *   const cache = new TTLCache<StockData>(24 * 60 * 60 * 1000); // 24h TTL
 *   const data  = await cache.getOrFetch(ticker, () => provider.getStockDetail(ticker));
 */
export class TTLCache<T> {
  private store = new Map<string, { value: T; expiresAt: number }>();

  constructor(private ttlMs: number) {}

  get(key: string): T | null {
    const entry = this.store.get(key);
    if (!entry) return null;
    if (Date.now() > entry.expiresAt) { this.store.delete(key); return null; }
    return entry.value;
  }

  set(key: string, value: T): void {
    this.store.set(key, { value, expiresAt: Date.now() + this.ttlMs });
  }

  async getOrFetch(key: string, fetcher: () => Promise<T>): Promise<T> {
    const cached = this.get(key);
    if (cached !== null) return cached;
    const value = await fetcher();
    this.set(key, value);
    return value;
  }

  delete(key: string): void {
    this.store.delete(key);
  }

  clear(): void {
    this.store.clear();
  }

  /** Remove all expired entries (call periodically to prevent unbounded growth). */
  prune(): void {
    const now = Date.now();
    for (const [key, entry] of Array.from(this.store)) {
      if (now > entry.expiresAt) this.store.delete(key);
    }
  }
}
