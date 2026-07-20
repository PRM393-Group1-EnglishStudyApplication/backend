import type { ExerciseOptionSeed, ExerciseSeed, LessonSeed, VocabularySeed } from './types.js';

function normalize(value: string): string {
  return value.trim().toLocaleLowerCase('en-US');
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function cloze(item: VocabularySeed): string {
  const result = item.exampleSentence.replace(new RegExp(escapeRegExp(item.word), 'i'), '____');
  return result === item.exampleSentence ? `____ — ${item.meaning}` : result;
}

function canonicalMatchingAnswer(items: VocabularySeed[]): string {
  return items
    .map((item) => `${normalize(item.word)}=${normalize(item.meaning)}`)
    .sort()
    .join(';');
}

function options(
  vocabulary: VocabularySeed[],
  targetIndex: number,
  field: 'word' | 'meaning'
): ExerciseOptionSeed[] {
  const indexes = [targetIndex];
  const seen = new Set([normalize(vocabulary[targetIndex][field])]);
  for (let offset = 1; offset < vocabulary.length && indexes.length < 4; offset += 1) {
    const index = (targetIndex + offset) % vocabulary.length;
    const value = normalize(vocabulary[index][field]);
    if (!seen.has(value)) {
      seen.add(value);
      indexes.push(index);
    }
  }
  const shift = targetIndex % indexes.length;
  const ordered = indexes.map((_, index) => indexes[(index + shift) % indexes.length]);
  return ordered.map((index, optionIndex) => ({
    optionText: vocabulary[index][field],
    isCorrect: index === targetIndex,
    orderIndex: optionIndex + 1,
  }));
}

function multipleChoice(
  lesson: LessonSeed,
  targetIndex: number,
  level: ExerciseSeed['level'],
  style: number,
  orderIndex: number
): ExerciseSeed {
  const item = lesson.vocabulary[targetIndex];
  const answerField: 'word' | 'meaning' = style === 0 || style === 3 ? 'meaning' : 'word';
  const prompts = [
    `Từ "${item.word}" có nghĩa là gì trong chủ đề ${lesson.title}?`,
    `Trong bài ${lesson.title}, chọn từ hoặc cụm từ tiếng Anh phù hợp với nghĩa "${item.meaning}".`,
    `Trong bài ${lesson.title}, chọn đáp án hoàn chỉnh câu: ${cloze(item)}`,
    `Trong bài ${lesson.title}, "${item.word}" có nghĩa là gì trong câu "${item.exampleSentence}"?`,
    `Trong bài ${lesson.title}, cụm từ nào diễn đạt đúng ý "${item.meaning}"?`,
    `Trong bài ${lesson.title}, từ nào phù hợp nhất với ngữ cảnh sau: ${cloze(item)}`,
  ];
  return {
    question: prompts[style],
    exerciseType: 'multiple_choice',
    level,
    correctAnswer: item[answerField],
    orderIndex,
    options: options(lesson.vocabulary, targetIndex, answerField),
  };
}

function fillBlank(
  lesson: LessonSeed,
  targetIndex: number,
  level: ExerciseSeed['level'],
  orderIndex: number
): ExerciseSeed {
  const item = lesson.vocabulary[targetIndex];
  return {
    question: `Trong bài ${lesson.title}, điền từ hoặc cụm từ còn thiếu để hoàn chỉnh câu: ${cloze(item)}`,
    exerciseType: 'fill_blank',
    level,
    correctAnswer: item.word,
    orderIndex,
    options: [],
  };
}

function translate(
  lesson: LessonSeed,
  targetIndex: number,
  level: ExerciseSeed['level'],
  orderIndex: number
): ExerciseSeed {
  const item = lesson.vocabulary[targetIndex];
  return {
    question: `Dịch sang tiếng Anh trong ngữ cảnh bài ${lesson.title}: "${item.meaning}".`,
    exerciseType: 'translate',
    level,
    correctAnswer: item.word,
    orderIndex,
    options: [],
  };
}

function matching(
  lesson: LessonSeed,
  startIndex: number,
  level: ExerciseSeed['level'],
  orderIndex: number
): ExerciseSeed {
  const items = lesson.vocabulary.slice(startIndex, startIndex + 4);
  return {
    question: `Nối bốn từ với nghĩa phù hợp trong chủ đề ${lesson.title} (nhóm ${startIndex === 0 ? 1 : 2}).`,
    exerciseType: 'matching',
    level,
    correctAnswer: canonicalMatchingAnswer(items),
    orderIndex,
    options: items.map((item, index) => ({
      optionText: `${item.word}::${item.meaning}`,
      isCorrect: false,
      orderIndex: index + 1,
    })),
  };
}

export function buildLessonExercises(lesson: LessonSeed): ExerciseSeed[] {
  return [
    multipleChoice(lesson, 0, 'easy', 0, 1),
    multipleChoice(lesson, 1, 'easy', 1, 2),
    multipleChoice(lesson, 2, 'easy', 2, 3),
    fillBlank(lesson, 0, 'easy', 4),
    fillBlank(lesson, 1, 'easy', 5),
    translate(lesson, 4, 'easy', 6),
    matching(lesson, 0, 'easy', 7),
    multipleChoice(lesson, 3, 'medium', 3, 8),
    multipleChoice(lesson, 4, 'medium', 4, 9),
    fillBlank(lesson, 2, 'medium', 10),
    translate(lesson, 5, 'medium', 11),
    matching(lesson, 4, 'medium', 12),
    multipleChoice(lesson, 5, 'hard', 5, 13),
    fillBlank(lesson, 3, 'hard', 14),
    translate(lesson, 6, 'hard', 15),
  ];
}

export { canonicalMatchingAnswer };
