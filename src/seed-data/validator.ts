import { buildLessonExercises, canonicalMatchingAnswer } from './exercise-builder.js';
import type { CourseSeed, VocabularySeed } from './types.js';

export interface CurriculumStats {
  courses: number;
  units: number;
  lessons: number;
  vocabulary: number;
  exercises: number;
  options: number;
  images: number;
}

const FORBIDDEN = /word_|sample meaning|sample sentence|lorem|example\.com|placeholder|todo|tbd/i;
const BROKEN_ENCODING = /\uFFFD|Ãƒ|Ã‚|Ä‘|á»|â€™/;
const CJK = /[\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff]/u;
const EXPECTED = { courses: 16, units: 48, lessons: 192, vocabulary: 1536, exercises: 2880, options: 6144, images: 192 };

const norm = (value: string) => value.trim().toLocaleLowerCase('en-US');

function matchingPairs(options: Array<{ optionText: string }>): VocabularySeed[] {
  return options.map((option) => {
    const [word, meaning] = option.optionText.split('::');
    return { word, meaning, pronunciation: '', exampleSentence: '' };
  });
}

export function validateCurriculum(courses: CourseSeed[]): CurriculumStats {
  const errors: string[] = [];
  const stats: CurriculumStats = { courses: courses.length, units: 0, lessons: 0, vocabulary: 0, exercises: 0, options: 0, images: 0 };
  const courseTitles = new Set<string>();
  const curriculumLessonTitles = new Set<string>();
  const imageUrls = new Set<string>();
  const questions = new Set<string>();
  const levelCounts = new Map<string, number>();

  courses.forEach((course, courseIndex) => {
    const coursePath = `Course ${courseIndex + 1} (${course.title})`;
    if ([course.title, course.description].some((value) => !value.trim() || FORBIDDEN.test(value) || BROKEN_ENCODING.test(value) || CJK.test(value))) {
      errors.push(`${coursePath}: invalid title or description`);
    }
    if (courseTitles.has(norm(course.title))) errors.push(`${coursePath}: duplicate title`);
    courseTitles.add(norm(course.title));
    levelCounts.set(course.targetLevel, (levelCounts.get(course.targetLevel) ?? 0) + 1);
    if (course.units.length !== 3) errors.push(`${coursePath}: expected 3 units`);
    stats.units += course.units.length;

    const unitTitles = new Set<string>();
    course.units.forEach((unit, unitIndex) => {
      const unitPath = `${coursePath} > Unit ${unitIndex + 1} (${unit.title})`;
      if (!unit.title.trim() || FORBIDDEN.test(unit.title) || BROKEN_ENCODING.test(unit.title) || CJK.test(unit.title)) {
        errors.push(`${unitPath}: invalid title`);
      }
      if (unitTitles.has(norm(unit.title))) errors.push(`${unitPath}: duplicate title`);
      unitTitles.add(norm(unit.title));
      if (unit.lessons.length !== 4) errors.push(`${unitPath}: expected 4 lessons`);
      stats.lessons += unit.lessons.length;

      const lessonTitles = new Set<string>();
      unit.lessons.forEach((lesson, lessonIndex) => {
        const lessonPath = `${unitPath} > Lesson ${lessonIndex + 1} (${lesson.title})`;
        if (!lesson.title.trim() || FORBIDDEN.test(lesson.title) || BROKEN_ENCODING.test(lesson.title) || CJK.test(lesson.title)) {
          errors.push(`${lessonPath}: invalid title`);
        }
        if (curriculumLessonTitles.has(norm(lesson.title))) errors.push(`${lessonPath}: duplicate curriculum lesson title`);
        curriculumLessonTitles.add(norm(lesson.title));
        if (lessonTitles.has(norm(lesson.title))) errors.push(`${lessonPath}: duplicate title`);
        lessonTitles.add(norm(lesson.title));
        if (lesson.vocabulary.length !== 8) errors.push(`${lessonPath}: expected 8 vocabulary items`);
        stats.vocabulary += lesson.vocabulary.length;

        const words = new Set<string>();
        lesson.vocabulary.forEach((item, itemIndex) => {
          const itemPath = `${lessonPath} > Vocabulary ${itemIndex + 1}`;
          const values = [item.word, item.meaning, item.pronunciation, item.exampleSentence];
          if (values.some((value) => !value.trim())) errors.push(`${itemPath}: empty field`);
          if (values.some((value) => FORBIDDEN.test(value) || BROKEN_ENCODING.test(value) || CJK.test(value))) {
            errors.push(`${itemPath}: placeholder, CJK, or broken encoding`);
          }
          if (!item.pronunciation.startsWith('/') || !item.pronunciation.endsWith('/')) errors.push(`${itemPath}: invalid IPA format`);
          if (words.has(norm(item.word))) errors.push(`${itemPath}: duplicate word in lesson`);
          words.add(norm(item.word));
          if (item.imageUrl) {
            stats.images += 1;
            if (!/^https:\/\/.+\.webp(?:\?.*)?$/i.test(item.imageUrl)) errors.push(`${itemPath}: invalid WebP HTTPS URL`);
            if (imageUrls.has(item.imageUrl)) errors.push(`${itemPath}: duplicate image URL`);
            imageUrls.add(item.imageUrl);
          }
        });

        const imageCount = lesson.vocabulary.filter((item) => Boolean(item.imageUrl)).length;
        const expectedImages = course.targetLevel === 'beginner' || course.targetLevel === 'elementary' ? 2 : 0;
        if (imageCount !== expectedImages) {
          errors.push(`${lessonPath}: expected ${expectedImages} vocabulary images, got ${imageCount}`);
        }

        const exercises = buildLessonExercises(lesson);
        stats.exercises += exercises.length;
        stats.options += exercises.reduce((sum, exercise) => sum + exercise.options.length, 0);
        const typeCounts = { multiple_choice: 0, fill_blank: 0, translate: 0, matching: 0 };
        const difficultyCounts = { easy: 0, medium: 0, hard: 0 };
        exercises.forEach((exercise) => {
          typeCounts[exercise.exerciseType] += 1;
          difficultyCounts[exercise.level] += 1;
          const exerciseValues = [exercise.question, exercise.correctAnswer, ...exercise.options.map((option) => option.optionText)];
          if (exerciseValues.some((value) => !value.trim() || FORBIDDEN.test(value) || BROKEN_ENCODING.test(value) || CJK.test(value))) {
            errors.push(`${lessonPath}: invalid exercise content at order ${exercise.orderIndex}`);
          }
          if (questions.has(norm(exercise.question))) errors.push(`${lessonPath}: duplicate curriculum question`);
          questions.add(norm(exercise.question));
          if (exercise.exerciseType === 'multiple_choice') {
            const correct = exercise.options.filter((option) => option.isCorrect);
            const uniqueOptions = new Set(exercise.options.map((option) => norm(option.optionText)));
            if (
              exercise.options.length !== 4 ||
              uniqueOptions.size !== 4 ||
              correct.length !== 1 ||
              correct[0]?.optionText !== exercise.correctAnswer
            ) {
              errors.push(`${lessonPath}: invalid multiple-choice options`);
            }
          }
          if (exercise.exerciseType === 'matching') {
            const uniqueOptions = new Set(exercise.options.map((option) => norm(option.optionText)));
            if (
              exercise.options.length !== 4 ||
              uniqueOptions.size !== 4 ||
              exercise.options.some((option) => option.optionText.split('::').length !== 2) ||
              canonicalMatchingAnswer(matchingPairs(exercise.options)) !== exercise.correctAnswer
            ) {
              errors.push(`${lessonPath}: invalid matching answer`);
            }
          }
          if (exercise.exerciseType === 'fill_blank' && !exercise.question.includes('____')) {
            errors.push(`${lessonPath}: fill-blank question has no blank`);
          }
        });
        if (JSON.stringify(typeCounts) !== JSON.stringify({ multiple_choice: 6, fill_blank: 4, translate: 3, matching: 2 })) errors.push(`${lessonPath}: invalid type distribution`);
        if (JSON.stringify(difficultyCounts) !== JSON.stringify({ easy: 7, medium: 5, hard: 3 })) errors.push(`${lessonPath}: invalid difficulty distribution`);
      });
    });
  });

  for (const level of ['beginner', 'elementary', 'intermediate', 'advanced']) {
    if (levelCounts.get(level) !== 4) errors.push(`Expected 4 courses for ${level}, got ${levelCounts.get(level) ?? 0}`);
  }
  for (const [key, expected] of Object.entries(EXPECTED)) {
    if (stats[key as keyof CurriculumStats] !== expected) errors.push(`Expected ${expected} ${key}, got ${stats[key as keyof CurriculumStats]}`);
  }
  if (errors.length) throw new Error(`Curriculum validation failed:\n- ${errors.join('\n- ')}`);
  return stats;
}
