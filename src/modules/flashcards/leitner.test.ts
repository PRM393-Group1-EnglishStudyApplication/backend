import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { applyLeitnerReview, BOX_INTERVAL_DAYS, MAX_BOX, MIN_BOX } from './leitner.js';

const NOW = new Date('2026-07-18T10:30:00.000Z');

describe('leitner.applyLeitnerReview - the moi (chua co box)', () => {
  it('vuot phai (known) -> box 2, +2 ngay luc 04:00 UTC', () => {
    const result = applyLeitnerReview(undefined, 'known', NOW);
    assert.equal(result.box, 2);
    assert.equal(result.nextReviewAt.toISOString(), '2026-07-20T04:00:00.000Z');
  });

  it('vuot trai (unknown) -> box 1, +1 ngay luc 04:00 UTC', () => {
    const result = applyLeitnerReview(undefined, 'unknown', NOW);
    assert.equal(result.box, 1);
    assert.equal(result.nextReviewAt.toISOString(), '2026-07-19T04:00:00.000Z');
  });
});

describe('leitner.applyLeitnerReview - da co box', () => {
  it('known thang 1 hop, interval theo hop moi', () => {
    const result = applyLeitnerReview(3, 'known', NOW);
    assert.equal(result.box, 4);
    assert.equal(result.nextReviewAt.toISOString(), '2026-07-25T04:00:00.000Z'); // +7 ngay
  });

  it('unknown luon ve hop 1 bat ke dang o hop nao', () => {
    const result = applyLeitnerReview(4, 'unknown', NOW);
    assert.equal(result.box, 1);
    assert.equal(result.nextReviewAt.toISOString(), '2026-07-19T04:00:00.000Z');
  });

  it('known o hop 5 (toi da) van giu nguyen hop 5, khong vuot qua MAX_BOX', () => {
    const result = applyLeitnerReview(MAX_BOX, 'known', NOW);
    assert.equal(result.box, 5);
    assert.equal(result.nextReviewAt.toISOString(), '2026-08-01T04:00:00.000Z'); // +14 ngay
  });

  it('unknown o hop 1 giu nguyen hop 1', () => {
    const result = applyLeitnerReview(MIN_BOX, 'unknown', NOW);
    assert.equal(result.box, 1);
  });
});

describe('leitner.applyLeitnerReview - chuan hoa gio', () => {
  it('luon chuan hoa ve 04:00:00.000 UTC bat ke gio hien tai', () => {
    const earlyMorning = new Date('2026-07-18T01:00:00.000Z');
    const lateNight = new Date('2026-07-18T23:59:59.999Z');

    const r1 = applyLeitnerReview(1, 'known', earlyMorning);
    const r2 = applyLeitnerReview(1, 'known', lateNight);

    assert.equal(r1.nextReviewAt.getUTCHours(), 4);
    assert.equal(r1.nextReviewAt.getUTCMinutes(), 0);
    assert.equal(r2.nextReviewAt.getUTCHours(), 4);
    assert.equal(r2.nextReviewAt.getUTCMinutes(), 0);
    // Ca 2 deu cong 2 ngay tu ngay cua "now", du gio bat dau khac nhau
    assert.equal(r1.nextReviewAt.toISOString(), '2026-07-20T04:00:00.000Z');
    assert.equal(r2.nextReviewAt.toISOString(), '2026-07-20T04:00:00.000Z');
  });
});

describe('leitner.BOX_INTERVAL_DAYS', () => {
  it('khop dung GR-2: 1->1, 2->2, 3->4, 4->7, 5->14 ngay', () => {
    assert.deepEqual(BOX_INTERVAL_DAYS, { 1: 1, 2: 2, 3: 4, 4: 7, 5: 14 });
  });
});
