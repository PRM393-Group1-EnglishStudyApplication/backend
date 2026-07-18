import type { FlashcardResult } from './model.js';

export const MIN_BOX = 1;
export const MAX_BOX = 5;

// Khoang cach on theo hop (ngay) - GR-2. Hang so server, cau hinh duoc.
export const BOX_INTERVAL_DAYS: Readonly<Record<number, number>> = {
  1: 1,
  2: 2,
  3: 4,
  4: 7,
  5: 14,
};

export interface LeitnerUpdateResult {
  box: number;
  nextReviewAt: Date;
}

// Chuan hoa thoi diem ve 04:00 sang UTC (gio server) cua ngay dich - tranh lech gio trong ngay (GR-3, NFR-5)
function normalizeToReviewHour(date: Date): Date {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate(), 4, 0, 0, 0));
}

// Ap dung 1 luot on Leitner 5 hop (GR-1..GR-3). Ham thuan -> unit test duoc.
// currentBox: undefined neu the moi chua tung on (coi nhu bat dau tu hop 1 truoc khi ap ket qua).
export function applyLeitnerReview(
  currentBox: number | undefined,
  result: FlashcardResult,
  now: Date = new Date()
): LeitnerUpdateResult {
  const baseBox = currentBox ?? MIN_BOX;
  const newBox = result === 'known' ? Math.min(baseBox + 1, MAX_BOX) : MIN_BOX;

  const target = new Date(now);
  target.setUTCDate(target.getUTCDate() + BOX_INTERVAL_DAYS[newBox]!);

  return { box: newBox, nextReviewAt: normalizeToReviewHour(target) };
}
