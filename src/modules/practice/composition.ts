import { ApiError } from '../../utils/ApiError.js';
import { type ExerciseLevel } from '../exercises/model.js';

export const PACK_SIZE = 10;
export const PACK_MIX: Record<ExerciseLevel, number> = {
  easy: 5,
  medium: 3,
  hard: 2,
};
export const PRACTICE_XP_REWARD = 10;

export const LESSON_DRAW_SIZE = 10;

// Chia so cau hoi can lay theo tung level, bu phan thieu theo thu tu de -> kho.
// Dieu kien: tong so cau kha dung >= size.
export function composeDraw(
  available: Record<ExerciseLevel, number>,
  size: number,
  mix: Record<ExerciseLevel, number>
): Record<ExerciseLevel, number> {
  const take: Record<ExerciseLevel, number> = {
    easy: Math.min(mix.easy, available.easy),
    medium: Math.min(mix.medium, available.medium),
    hard: Math.min(mix.hard, available.hard),
  };

  let shortfall = size - (take.easy + take.medium + take.hard);

  if (shortfall > 0) {
    const refillOrder: ExerciseLevel[] = ['easy', 'medium', 'hard'];
    for (const level of refillOrder) {
      const remainingCapacity = available[level] - take[level];
      const toTake = Math.min(shortfall, remainingCapacity);
      take[level] += toTake;
      shortfall -= toTake;
      if (shortfall <= 0) break;
    }
  }

  return take;
}

export function buildPackComposition(available: Record<ExerciseLevel, number>): Record<ExerciseLevel, number> {
  const totalAvailable = Object.values(available).reduce((sum, val) => sum + val, 0);
  if (totalAvailable < PACK_SIZE) {
    throw ApiError.badRequest('Ngan hang cau hoi chua du 10 cau de luyen tap.');
  }

  return composeDraw(available, PACK_SIZE, PACK_MIX);
}

export function shuffle<T>(array: T[]): T[] {
  const arr = [...array];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const temp = arr[i];
    arr[i] = arr[j];
    arr[j] = temp;
  }
  return arr;
}
