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
import { Types } from 'mongoose';

export type SubmittedPracticeAnswer = {
  exerciseId: string;
  userAnswer?: string;
};

type LatestAnswerRow = {
  _id: Types.ObjectId;
  answered_at?: Date;
  is_correct?: boolean;
  user_answer?: string;
};

type LatestWrongAnswerFacet = {
  items: LatestAnswerRow[];
  total: Array<{ value: number }>;
};

async function getLatestWrongAnswerRows(
  userId: string,
  limit: number
): Promise<{ rows: LatestAnswerRow[]; total: number }> {
  const [result] = await UserExerciseAnswerModel.aggregate<LatestWrongAnswerFacet>([
    { $match: { user_id: toObjectId(userId, 'userId') } },
    { $sort: { answered_at: -1, _id: -1 } },
    {
      $group: {
        _id: '$exercise_id',
        answered_at: { $first: '$answered_at' },
        is_correct: { $first: '$is_correct' },
        user_answer: { $first: '$user_answer' },
      },
    },
    { $match: { is_correct: false } },
    {
      $lookup: {
        from: 'exercises',
        localField: '_id',
        foreignField: '_id',
        as: 'exercise',
      },
    },
    { $match: { 'exercise.0': { $exists: true } } },
    { $sort: { answered_at: -1, _id: -1 } },
    {
      $facet: {
        items: [{ $limit: limit }, { $project: { exercise: 0 } }],
        total: [{ $count: 'value' }],
      },
    },
  ]);

  return {
    rows: result?.items ?? [],
    total: result?.total[0]?.value ?? 0,
  };
}

async function getLatestAnswerRowsForExercises(
  userId: string,
  exerciseIds: Types.ObjectId[]
): Promise<LatestAnswerRow[]> {
  return UserExerciseAnswerModel.aggregate<LatestAnswerRow>([
    {
      $match: {
        user_id: toObjectId(userId, 'userId'),
        exercise_id: { $in: exerciseIds },
      },
    },
    { $sort: { answered_at: -1, _id: -1 } },
    {
      $group: {
        _id: '$exercise_id',
        answered_at: { $first: '$answered_at' },
        is_correct: { $first: '$is_correct' },
      },
    },
  ]);
}

export async function getWrongAnswerPack(userId: string, limit = 10) {
  const { rows, total } = await getLatestWrongAnswerRows(userId, limit);
  const exerciseIds = rows.map((row) => row._id);
  const [exercises, options] = await Promise.all([
    ExerciseModel.find({ _id: { $in: exerciseIds } }).lean(),
    ExerciseOptionModel.find({ exercise_id: { $in: exerciseIds } })
      .sort({ order_index: 1, _id: 1 })
      .lean(),
  ]);
  const exerciseById = new Map(exercises.map((exercise) => [exercise._id.toString(), exercise]));

  const items = rows.flatMap((row) => {
    const exercise = exerciseById.get(row._id.toString());
    if (!exercise) {
      return [];
    }
    return [
      {
        ...exercise,
        _id: exercise._id.toString(),
        lesson_id: exercise.lesson_id.toString(),
        last_user_answer: row.user_answer ?? '',
        options: options
          .filter((option) => option.exercise_id.toString() === exercise._id.toString())
          .map((option) => ({
            ...option,
            _id: option._id.toString(),
            exercise_id: option.exercise_id.toString(),
          })),
      },
    ];
  });

  return { items, total };
}

export async function submitWrongAnswerReview(
  user: UserDocument,
  answers: SubmittedPracticeAnswer[]
) {
  const uniqueIds = new Set(answers.map((answer) => answer.exerciseId));
  if (uniqueIds.size !== answers.length) {
    throw ApiError.badRequest('Danh sach cau sai khong duoc trung lap.');
  }

  const exerciseIds = answers.map((answer) => toObjectId(answer.exerciseId, 'exerciseId'));
  const latestRows = await getLatestAnswerRowsForExercises(user._id.toString(), exerciseIds);
  if (
    latestRows.length !== exerciseIds.length ||
    latestRows.some((row) => row.is_correct !== false)
  ) {
    throw ApiError.badRequest('Mot hoac nhieu cau hoi khong con trong danh sach cau sai.');
  }

  const [exercises, options] = await Promise.all([
    ExerciseModel.find({ _id: { $in: exerciseIds } }).lean(),
    ExerciseOptionModel.find({ exercise_id: { $in: exerciseIds } }).lean(),
  ]);
  if (exercises.length !== exerciseIds.length) {
    throw ApiError.badRequest('Mot hoac nhieu Exercise ID khong hop le.');
  }

  const answerMap = new Map(
    answers.map((answer) => [answer.exerciseId, answer.userAnswer ?? ''])
  );
  let correctAnswers = 0;
  const answerDocs = exercises.map((exercise) => {
    const exerciseId = exercise._id.toString();
    const userAnswer = answerMap.get(exerciseId) ?? '';
    const exerciseOptions = options.filter(
      (option) => option.exercise_id.toString() === exerciseId
    );
    const correctOption = exerciseOptions.find((option) => option.is_correct);
    const isCorrect = isAnswerCorrect(userAnswer, [
      exercise.correct_answer,
      correctOption?.option_text,
      correctOption?._id.toString(),
    ]);
    if (isCorrect) {
      correctAnswers += 1;
    }
    return {
      user_id: user._id,
      exercise_id: exercise._id,
      user_answer: userAnswer,
      is_correct: isCorrect,
      answered_at: new Date(),
    };
  });

  await UserExerciseAnswerModel.insertMany(answerDocs);
  const { total: remainingWrongAnswers } = await getLatestWrongAnswerRows(
    user._id.toString(),
    1
  );

  return {
    totalQuestions: answers.length,
    correctAnswers,
    score: calculateScore(correctAnswers, answers.length),
    remainingWrongAnswers,
  };
}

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
