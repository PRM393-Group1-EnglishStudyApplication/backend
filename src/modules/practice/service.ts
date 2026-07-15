import { ApiError } from '../../utils/ApiError.js';
import { toObjectId } from '../../utils/mongo.js';
import { ExerciseModel, ExerciseOptionModel } from '../exercises/model.js';
import { UserExerciseAnswerModel } from '../progress/model.js';
import { PracticeAttemptModel } from './model.js';
import { buildPackComposition, shuffle, PACK_SIZE, PRACTICE_XP_REWARD } from './composition.js';
import { awardXpAndCollectAchievements } from '../lessons/rewards.js';
import { applyLessonHeartCost } from '../hearts/service.js';
import { isAnswerCorrect, calculateScore, isPassing } from '../lessons/scoring.js';
import { type UserDocument } from '../auth/model.js';

export type SubmittedPracticeAnswer = {
  exerciseId: string;
  userAnswer?: string;
};

export async function generatePracticePack() {
  const available = {
    easy: await ExerciseModel.countDocuments({ level: 'easy' }),
    medium: await ExerciseModel.countDocuments({ level: 'medium' }),
    hard: await ExerciseModel.countDocuments({ level: 'hard' }),
  };

  const mix = buildPackComposition(available);

  // Aggregate random exercises per level
  const easyEx = await ExerciseModel.aggregate([
    { $match: { level: 'easy' } },
    { $sample: { size: mix.easy } },
  ]);
  const mediumEx = await ExerciseModel.aggregate([
    { $match: { level: 'medium' } },
    { $sample: { size: mix.medium } },
  ]);
  const hardEx = await ExerciseModel.aggregate([
    { $match: { level: 'hard' } },
    { $sample: { size: mix.hard } },
  ]);

  const exercises = [...easyEx, ...mediumEx, ...hardEx];
  const exerciseIds = exercises.map((ex) => ex._id);

  const options = await ExerciseOptionModel.find({
    exercise_id: { $in: exerciseIds },
  })
    .sort({ order_index: 1, _id: 1 })
    .lean();

  const exercisesWithOptions = exercises.map((exercise) => ({
    ...exercise,
    _id: exercise._id.toString(),
    lesson_id: exercise.lesson_id.toString(),
    options: options
      .filter((option) => option.exercise_id.toString() === exercise._id.toString())
      .map((o) => ({
        ...o,
        _id: o._id.toString(),
        exercise_id: o.exercise_id.toString(),
      })),
  }));

  return shuffle(exercisesWithOptions);
}

export async function submitPractice(user: UserDocument, answers: SubmittedPracticeAnswer[]) {
  // Validate duplicate IDs
  const uniqueIds = new Set(answers.map((a) => a.exerciseId));
  if (uniqueIds.size !== PACK_SIZE || answers.length !== PACK_SIZE) {
    throw ApiError.badRequest('Phai submit dung 10 cau hoi practice khong trung lap.');
  }

  // Fetch exercises and options
  const exerciseIds = answers.map((a) => toObjectId(a.exerciseId));
  const exercises = await ExerciseModel.find({ _id: { $in: exerciseIds } }).lean();
  if (exercises.length !== PACK_SIZE) {
    throw ApiError.badRequest('Mot hoac nhieu Exercise ID khong hop le.');
  }

  const options = await ExerciseOptionModel.find({
    exercise_id: { $in: exerciseIds },
  }).lean();

  const answerMap = new Map(answers.map((a) => [a.exerciseId, a.userAnswer ?? '']));
  let correctAnswers = 0;
  const answerDocs = [];

  for (const exercise of exercises) {
    const exerciseIdStr = exercise._id.toString();
    const userAnswer = answerMap.get(exerciseIdStr) ?? '';
    const exerciseOptions = options.filter((option) => option.exercise_id.toString() === exerciseIdStr);
    const correctOption = exerciseOptions.find((option) => option.is_correct);
    const isCorrect = isAnswerCorrect(userAnswer, [
      exercise.correct_answer,
      correctOption?.option_text,
      correctOption?._id.toString(),
    ]);

    if (isCorrect) {
      correctAnswers += 1;
    }

    answerDocs.push({
      user_id: user._id,
      exercise_id: exercise._id,
      user_answer: userAnswer,
      is_correct: isCorrect,
      answered_at: new Date(),
    });
  }

  const wrongAnswers = PACK_SIZE - correctAnswers;
  const score = calculateScore(correctAnswers, PACK_SIZE);

  // Apply hearts cost
  const heart = await applyLessonHeartCost(user._id.toString(), wrongAnswers);

  // Record user exercise answers
  await UserExerciseAnswerModel.insertMany(answerDocs);

  let earnedXp = 0;
  let unlockedAchievements: unknown[] = [];

  if (isPassing(score)) {
    earnedXp = PRACTICE_XP_REWARD;
    unlockedAchievements = await awardXpAndCollectAchievements(user._id, earnedXp);
  }

  // Record Practice Attempt
  await PracticeAttemptModel.create({
    user_id: user._id,
    total_questions: PACK_SIZE,
    correct_answers: correctAnswers,
    score,
    earned_xp: earnedXp,
    created_at: new Date(),
  });

  return {
    totalQuestions: PACK_SIZE,
    correctAnswers,
    score,
    earnedXp,
    currentHearts: heart.current_hearts,
    unlockedAchievements,
  };
}
