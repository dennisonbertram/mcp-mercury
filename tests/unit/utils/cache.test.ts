/**
 * Tests for the caching utility
 * Purpose: Ensure the cache properly stores and retrieves data with TTL support
 */

import { CacheManager } from '../../../src/server/utils/cache.js';

describe('CacheManager', () => {
  let cache: CacheManager<any>;

  beforeEach(() => {
    jest.useFakeTimers();
    cache = new CacheManager<any>();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  describe('set and get', () => {
    it('should store and retrieve values', () => {
      const testData = { id: '123', name: 'Test' };
      cache.set('test-key', testData, 5000);
      
      const retrieved = cache.get('test-key');
      expect(retrieved).toEqual(testData);
    });

    it('should return undefined for non-existent keys', () => {
      const result = cache.get('non-existent');
      expect(result).toBeUndefined();
    });

    it('should expire values after TTL', () => {
      const testData = { id: '456' };
      cache.set('expiring-key', testData, 1000); // 1 second TTL
      
      // Value should exist immediately
      expect(cache.get('expiring-key')).toEqual(testData);
      
      // Advance time past TTL
      jest.advanceTimersByTime(1001);
      
      // Value should be expired
      expect(cache.get('expiring-key')).toBeUndefined();
    });

    it('should handle zero TTL as immediate expiration', () => {
      cache.set('zero-ttl', { data: 'test' }, 0);
      expect(cache.get('zero-ttl')).toBeUndefined();
    });
  });

  describe('delete', () => {
    it('should remove cached values', () => {
      cache.set('to-delete', { value: 'data' }, 5000);
      expect(cache.get('to-delete')).toBeDefined();
      
      cache.delete('to-delete');
      expect(cache.get('to-delete')).toBeUndefined();
    });

    it('should handle deleting non-existent keys gracefully', () => {
      expect(() => cache.delete('non-existent')).not.toThrow();
    });
  });

  describe('clear', () => {
    it('should remove all cached values', () => {
      cache.set('key1', { a: 1 }, 5000);
      cache.set('key2', { b: 2 }, 5000);
      cache.set('key3', { c: 3 }, 5000);
      
      cache.clear();
      
      expect(cache.get('key1')).toBeUndefined();
      expect(cache.get('key2')).toBeUndefined();
      expect(cache.get('key3')).toBeUndefined();
    });
  });

  describe('has', () => {
    it('should return true for existing non-expired values', () => {
      cache.set('exists', { data: 'value' }, 5000);
      expect(cache.has('exists')).toBe(true);
    });

    it('should return false for non-existent keys', () => {
      expect(cache.has('does-not-exist')).toBe(false);
    });

    it('should return false for expired values', () => {
      cache.set('will-expire', { data: 'value' }, 1000);
      jest.advanceTimersByTime(1001);
      expect(cache.has('will-expire')).toBe(false);
    });
  });

  describe('getOrSet', () => {
    it('should return cached value if exists', async () => {
      const existingData = { cached: true };
      cache.set('cached-key', existingData, 5000);
      
      const factory = jest.fn().mockResolvedValue({ cached: false });
      const result = await cache.getOrSet('cached-key', factory, 5000);
      
      expect(result).toEqual(existingData);
      expect(factory).not.toHaveBeenCalled();
    });

    it('should call factory and cache result if not exists', async () => {
      const newData = { fresh: true };
      const factory = jest.fn().mockResolvedValue(newData);
      
      const result = await cache.getOrSet('new-key', factory, 5000);
      
      expect(result).toEqual(newData);
      expect(factory).toHaveBeenCalledTimes(1);
      expect(cache.get('new-key')).toEqual(newData);
    });

    it('should call factory if value is expired', async () => {
      const oldData = { old: true };
      const newData = { new: true };
      
      cache.set('expired-key', oldData, 1000);
      jest.advanceTimersByTime(1001);
      
      const factory = jest.fn().mockResolvedValue(newData);
      const result = await cache.getOrSet('expired-key', factory, 5000);
      
      expect(result).toEqual(newData);
      expect(factory).toHaveBeenCalledTimes(1);
    });
  });
});