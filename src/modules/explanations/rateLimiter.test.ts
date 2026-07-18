import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { RateLimiter } from './rateLimiter.js';

const HOUR = 60 * 60 * 1000;

describe('explanations.RateLimiter', () => {
  it('cho phep goi khi con trong quota', () => {
    const limiter = new RateLimiter(3, HOUR);
    assert.equal(limiter.consume('user-1', 0), true);
    assert.equal(limiter.consume('user-1', 1), true);
    assert.equal(limiter.consume('user-1', 2), true);
  });

  it('chan khi vuot quota trong cung cua so', () => {
    const limiter = new RateLimiter(2, HOUR);
    assert.equal(limiter.consume('user-1', 0), true);
    assert.equal(limiter.consume('user-1', 100), true);
    assert.equal(limiter.consume('user-1', 200), false);
  });

  it('reset quota sau khi het cua so thoi gian', () => {
    const limiter = new RateLimiter(1, HOUR);
    assert.equal(limiter.consume('user-1', 0), true);
    assert.equal(limiter.consume('user-1', HOUR - 1), false);
    assert.equal(limiter.consume('user-1', HOUR), true);
  });

  it('cac user khac nhau co quota doc lap', () => {
    const limiter = new RateLimiter(1, HOUR);
    assert.equal(limiter.consume('user-1', 0), true);
    assert.equal(limiter.consume('user-2', 0), true);
    assert.equal(limiter.consume('user-1', 1), false);
  });

  it('reset() xoa toan bo state', () => {
    const limiter = new RateLimiter(1, HOUR);
    assert.equal(limiter.consume('user-1', 0), true);
    limiter.reset();
    assert.equal(limiter.consume('user-1', 1), true);
  });
});
