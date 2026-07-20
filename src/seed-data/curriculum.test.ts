import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { englishCurriculum } from './curriculum.generated.js';
import { buildLessonExercises } from './exercise-builder.js';
import { validateCurriculum } from './validator.js';

describe('production English curriculum seed', () => {
  it('contains the complete validated A1-B2 curriculum', () => {
    assert.deepEqual(validateCurriculum(englishCurriculum), {
      courses: 16,
      units: 48,
      lessons: 192,
      vocabulary: 1536,
      exercises: 2880,
      options: 6144,
      images: 192,
    });
  });

  it('builds every lesson with the supported type and difficulty mix', () => {
    for (const course of englishCurriculum) {
      for (const unit of course.units) {
        for (const lesson of unit.lessons) {
          const exercises = buildLessonExercises(lesson);
          assert.equal(exercises.length, 15);
          assert.deepEqual(
            exercises.reduce<Record<string, number>>((counts, exercise) => {
              counts[exercise.exerciseType] = (counts[exercise.exerciseType] ?? 0) + 1;
              return counts;
            }, {}),
            { multiple_choice: 6, fill_blank: 4, translate: 3, matching: 2 }
          );
        }
      }
    }
  });
});
