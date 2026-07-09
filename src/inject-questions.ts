import { connectDB, disconnectDB } from './config/database.js';
import { logger } from './config/logger.js';
import { ExerciseModel, ExerciseOptionModel, type ExerciseLevel, type ExerciseType } from './modules/exercises/model.js';
import { LessonModel } from './modules/lessons/model.js';

// Bom cau hoi vao mot lesson de test co che rut ngau nhien theo do kho.
// Cach dung:
//   npm run db:inject                 -> bom vao lesson dau tien
//   npm run db:inject -- <lessonId>   -> bom vao lesson chi dinh
// Bo cau hoi: 6 easy + 5 medium + 4 hard (du de draw 10 cau 5/3/2).

type QuestionSpec = {
  question: string;
  exercise_type: ExerciseType;
  level: ExerciseLevel;
  correct_answer: string;
  options?: Array<{ option_text: string; is_correct: boolean }>;
};

const questions: QuestionSpec[] = [
  // ---- easy (6) ----
  {
    question: "Choose the correct meaning of 'goodbye'.",
    exercise_type: 'multiple_choice',
    level: 'easy',
    correct_answer: 'tam biet',
    options: [
      { option_text: 'tam biet', is_correct: true },
      { option_text: 'xin chao', is_correct: false },
      { option_text: 'cam on', is_correct: false },
    ],
  },
  {
    question: "Choose the correct meaning of 'cat'.",
    exercise_type: 'multiple_choice',
    level: 'easy',
    correct_answer: 'con meo',
    options: [
      { option_text: 'con meo', is_correct: true },
      { option_text: 'con cho', is_correct: false },
      { option_text: 'con ca', is_correct: false },
    ],
  },
  { question: 'Translate: yes', exercise_type: 'translate', level: 'easy', correct_answer: 'vang' },
  { question: 'Translate: no', exercise_type: 'translate', level: 'easy', correct_answer: 'khong' },
  { question: 'Fill blank: Good ___! (buoi sang)', exercise_type: 'fill_blank', level: 'easy', correct_answer: 'morning' },
  {
    question: "Choose the correct meaning of 'water'.",
    exercise_type: 'multiple_choice',
    level: 'easy',
    correct_answer: 'nuoc',
    options: [
      { option_text: 'nuoc', is_correct: true },
      { option_text: 'lua', is_correct: false },
      { option_text: 'dat', is_correct: false },
    ],
  },
  // ---- medium (5) ----
  { question: 'Translate: How are you?', exercise_type: 'translate', level: 'medium', correct_answer: 'ban khoe khong' },
  { question: 'Fill blank: I ___ a student.', exercise_type: 'fill_blank', level: 'medium', correct_answer: 'am' },
  {
    question: 'Which sentence is correct?',
    exercise_type: 'multiple_choice',
    level: 'medium',
    correct_answer: 'She goes to school every day.',
    options: [
      { option_text: 'She goes to school every day.', is_correct: true },
      { option_text: 'She go to school every day.', is_correct: false },
      { option_text: 'She going to school every day.', is_correct: false },
    ],
  },
  { question: 'Fill blank: They ___ playing football now.', exercise_type: 'fill_blank', level: 'medium', correct_answer: 'are' },
  { question: 'Translate: See you tomorrow', exercise_type: 'translate', level: 'medium', correct_answer: 'hen gap lai ngay mai' },
  // ---- hard (4) ----
  { question: 'Fill blank: If I ___ rich, I would travel the world.', exercise_type: 'fill_blank', level: 'hard', correct_answer: 'were' },
  {
    question: "Choose the word closest in meaning to 'essential'.",
    exercise_type: 'multiple_choice',
    level: 'hard',
    correct_answer: 'necessary',
    options: [
      { option_text: 'necessary', is_correct: true },
      { option_text: 'optional', is_correct: false },
      { option_text: 'temporary', is_correct: false },
      { option_text: 'typical', is_correct: false },
    ],
  },
  { question: 'Fill blank: By next year, she will ___ finished her degree.', exercise_type: 'fill_blank', level: 'hard', correct_answer: 'have' },
  {
    question: 'Translate: Practice makes perfect',
    exercise_type: 'translate',
    level: 'hard',
    correct_answer: 'co cong mai sat co ngay nen kim',
  },
];

async function main(): Promise<void> {
  await connectDB();

  const lessonId = process.argv[2];
  const lesson = lessonId ? await LessonModel.findById(lessonId) : await LessonModel.findOne().sort({ _id: 1 });
  if (!lesson) {
    throw new Error(lessonId ? `Lesson ${lessonId} khong ton tai.` : 'Chua co lesson nao trong DB. Chay npm run db:seed truoc.');
  }

  const lastExercise = await ExerciseModel.findOne({ lesson_id: lesson._id }).sort({ order_index: -1 }).lean();
  let orderIndex = lastExercise?.order_index ?? 0;

  for (const spec of questions) {
    orderIndex += 1;
    const exercise = await ExerciseModel.create({
      lesson_id: lesson._id,
      question: spec.question,
      exercise_type: spec.exercise_type,
      level: spec.level,
      correct_answer: spec.correct_answer,
      order_index: orderIndex,
    });

    if (spec.options?.length) {
      await ExerciseOptionModel.insertMany(
        spec.options.map((option, index) => ({
          exercise_id: exercise._id,
          option_text: option.option_text,
          is_correct: option.is_correct,
          order_index: index,
        }))
      );
    }
  }

  const total = await ExerciseModel.countDocuments({ lesson_id: lesson._id });
  logger.info(`Injected ${questions.length} questions into lesson "${lesson.title}" (${lesson._id}). Pool size: ${total}.`);
  await disconnectDB();
}

main().catch(async (error) => {
  logger.error(error);
  await disconnectDB();
  process.exit(1);
});
