/**
 * Cache Manager Utility
 * Purpose: In-memory cache with TTL support for Mercury API responses
 * Used to reduce API calls and improve performance while respecting data freshness requirements
 */

interface CacheEntry<T> {
  data: T;
  expiresAt: number;
}

/**
 * Generic cache manager with TTL support
 * Provides simple in-memory caching for any data type
 */
export class CacheManager<T> {
  private cache: Map<string, CacheEntry<T>>;

  constructor() {
    this.cache = new Map();
  }

  /**
   * Set a value in the cache with TTL
   * @param key - Cache key
   * @param value - Value to cache
   * @param ttlMs - Time to live in milliseconds
   */
  set(key: string, value: T, ttlMs: number): void {
    if (ttlMs <= 0) {
      // Don't cache if TTL is 0 or negative
      return;
    }

    const expiresAt = Date.now() + ttlMs;
    this.cache.set(key, { data: value, expiresAt });
  }

  /**
   * Get a value from cache if not expired
   * @param key - Cache key
   * @returns Cached value or undefined if not found/expired
   */
  get(key: string): T | undefined {
    const entry = this.cache.get(key);
    
    if (!entry) {
      return undefined;
    }

    if (Date.now() > entry.expiresAt) {
      // Entry has expired, remove it
      this.cache.delete(key);
      return undefined;
    }

    return entry.data;
  }

  /**
   * Check if a key exists and is not expired
   * @param key - Cache key
   * @returns True if key exists and is not expired
   */
  has(key: string): boolean {
    return this.get(key) !== undefined;
  }

  /**
   * Delete a specific key from cache
   * @param key - Cache key to delete
   */
  delete(key: string): void {
    this.cache.delete(key);
  }

  /**
   * Clear all cached values
   */
  clear(): void {
    this.cache.clear();
  }

  /**
   * Get value from cache or call factory function if not present/expired
   * @param key - Cache key
   * @param factory - Function to generate value if not cached
   * @param ttlMs - TTL for the cached value
   * @returns Cached or newly generated value
   */
  async getOrSet(key: string, factory: () => Promise<T>, ttlMs: number): Promise<T> {
    const cached = this.get(key);
    
    if (cached !== undefined) {
      return cached;
    }

    const value = await factory();
    this.set(key, value, ttlMs);
    return value;
  }
}