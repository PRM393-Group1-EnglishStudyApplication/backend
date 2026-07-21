import { ApiError } from '../../utils/ApiError.js';
import { isDuplicateKeyError, toObjectId } from '../../utils/mongo.js';
import { calculateScore, isAnswerCorrect, isPassing } from './scoring.js';
import { composeDraw, shuffle, LESSON_DRAW_SIZE, PACK_MIX } from '../practice/composition.js';
import { ExerciseModel, ExerciseOptionModel, type ExerciseLevel } from '../exercises/model.js';
import { applyLessonHeartCost } from '../hearts/service.js';
import { type UserDocument } from '../auth/model.js';
import { UserExerciseAnswerModel, UserProgressModel } from '../progress/model.js';
import { LessonVocabularyModel, VocabularyModel } from '../vocabulary/model.js';
import { LessonModel, type ILesson } from './model.js';
import { ProcessedSubmissionModel } from './processed-submission.model.js';
import { awardXpAndCollectAchievements } from './rewards.js';
import { recordLessonCompletion } from '../streak/service.js';

type SubmittedAnswer = {
  exerciseId: string;
  userAnswer?: string;
};

export interface SubmitLessonResult {
  totalQuestions: number;
  correctAnswers: number;
  score: number;
  earnedXp: number;
  currentHearts: number;
  unlockedAchievements: unknown[];
}

export function listLessonsByUnit(unitId: string) {
  return LessonModel.find({ unit_id: toObjectId(unitId, 'unitId') }).sort({ order_index: 1 }).lean();
}

// Rut ngau nhien toi da LESSON_DRAW_SIZE cau theo ti le do kho; bai it cau thi tra het (xao thu tu).
export function drawLessonExercises<T extends { level: ExerciseLevel }>(pool: T[]): T[] {
  if (pool.length <= LESSON_DRAW_SIZE) {
    return shuffle(pool);
  }

  const byLevel: Record<ExerciseLevel, T[]> = { easy: [], medium: [], hard: [] };
  for (const exercise of pool) {
    byLevel[exercise.level].push(exercise);
  }

  const take = composeDraw(
    { easy: byLevel.easy.length, medium: byLevel.medium.length, hard: byLevel.hard.length },
    LESSON_DRAW_SIZE,
    PACK_MIX
  );

  const drawn = (['easy', 'medium', 'hard'] as const).flatMap((level) =>
    shuffle(byLevel[level]).slice(0, take[level])
  );

  return shuffle(drawn);
}

export async function getLessonDetail(id: string) {
  const lesson = await LessonModel.findById(toObjectId(id)).lean();
  if (!lesson) {
    throw ApiError.notFound('Lesson khong ton tai.');
  }

  const links = await LessonVocabularyModel.find({ lesson_id: lesson._id }).lean();
  const vocabulary = await VocabularyModel.find({ _id: { $in: links.map((link) => link.vocabulary_id) } }).lean();
  const pool = await ExerciseModel.find({ lesson_id: lesson._id }).sort({ order_index: 1 }).lean();
  const exercises = drawLessonExercises(pool);
  const options = await ExerciseOptionModel.find({ exercise_id: { $in: exercises.map((exercise) => exercise._id) } }).lean();

  return {
    ...lesson,
    vocabulary,
    exercises: exercises.map((exercise) => ({
      ...exercise,
      options: options.filter((option) => option.exercise_id.toString() === exercise._id.toString()),
    })),
  };
}

export function createLesson(payload: ILesson) {
  return LessonModel.create(payload);
}

export async function updateLesson(id: string, payload: Partial<ILesson>) {
  const lesson = await LessonModel.findByIdAndUpdate(toObjectId(id), payload, { new: true, runValidators: true });
  if (!lesson) {
    throw ApiError.notFound('Lesson khong ton tai.');
  }
  return lesson;
}

export async function deleteLesson(id: string) {
  const lesson = await LessonModel.findByIdAndDelete(toObjectId(id));
  if (!lesson) {
    throw ApiError.notFound('Lesson khong ton tai.');
  }
  return lesson;
}

// FR-12: neu client gui client_submission_id (UUID sinh khi lam bai offline), dam bao
// moi lan nop chi duoc cham dung 1 lan du client retry khi sync bi timeout roi co mang lai.
// Khong co field nay -> hoat dong nhu cu (tuong thich nguoc).
export async function submitLesson(
  user: UserDocument,
  lessonId: string,
  answers: SubmittedAnswer[],
  clientSubmissionId?: string
): Promise<SubmitLessonResult> {
  if (!clientSubmissionId) {
    return scoreLessonSubmission(user, lessonId, answers);
  }

  // Da cham xong truoc do -> tra lai ket qua cu (idempotent replay).
  const existing = await ProcessedSubmissionModel.findOne({
    user_id: user._id,
    client_submission_id: clientSubmissionId,
  });
  if (existing?.result) {
    return existing.result as SubmitLessonResult;
  }

  // Giu cho id truoc khi cham (claim-first) de request song song khong cong XP 2 lan.
  let claim = existing;
  if (!claim) {
    try {
      claim = await ProcessedSubmissionModel.create({
        user_id: user._id,
        client_submission_id: clientSubmissionId,
        lesson_id: toObjectId(lessonId, 'lessonId'),
      });
    } catch (error) {
      if (isDuplicateKeyError(error)) {
        // Mot request khac vua giu cho id nay. Cho ket qua cu neu da co, khong thi bao dang xu ly.
        const concurrent = await ProcessedSubmissionModel.findOne({
          user_id: user._id,
          client_submission_id: clientSubmissionId,
        });
        if (concurrent?.result) {
          return concurrent.result as SubmitLessonResult;
        }
        throw ApiError.conflict('Bai nop dang duoc xu ly, vui long thu lai sau.');
      }
      throw error;
    }
  }

  const result = await scoreLessonSubmission(user, lessonId, answers);
  claim.result = result;
  claim.processed_at = new Date();
  await claim.save();
  return result;
}

async function scoreLessonSubmission(
  user: UserDocument,
  lessonId: string,
  answers: SubmittedAnswer[]
): Promise<SubmitLessonResult> {
  const lessonObjectId = toObjectId(lessonId, 'lessonId');
  const lesson = await LessonModel.findById(lessonObjectId);
  if (!lesson) {
    throw ApiError.notFound('Lesson khong ton tai.');
  }

  if (!answers.length) {
    throw ApiError.badRequest('Danh sach cau tra loi trong.');
  }

  const answerMap = new Map(answers.map((answer) => [answer.exerciseId, answer.userAnswer ?? '']));
  if (answerMap.size !== answers.length) {
    throw ApiError.badRequest('Danh sach cau hoi khong hop le.');
  }

  const exerciseIds = [...answerMap.keys()].map((id) => toObjectId(id, 'exerciseId'));
  const exercises = await ExerciseModel.find({ _id: { $in: exerciseIds }, lesson_id: lessonObjectId });
  if (exercises.length !== answerMap.size) {
    throw ApiError.badRequest('Danh sach cau hoi khong hop le.');
  }

  const options = await ExerciseOptionModel.find({ exercise_id: { $in: exercises.map((exercise) => exercise._id) } });
  let correctAnswers = 0;
  const answerDocs = [];

  for (const exercise of exercises) {
    const userAnswer = answerMap.get(exercise._id.toString()) ?? '';
    const exerciseOptions = options.filter((option) => option.exercise_id.toString() === exercise._id.toString());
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

  const totalQuestions = exercises.length;
  const wrongAnswers = totalQuestions - correctAnswers;
  const score = calculateScore(correctAnswers, totalQuestions);
  const heart = await applyLessonHeartCost(user._id.toString(), wrongAnswers);

  await UserExerciseAnswerModel.insertMany(answerDocs);

  let earnedXp = 0;
  let unlockedAchievements: unknown[] = [];

  if (isPassing(score)) {
    earnedXp = lesson.xp_reward;
    await UserProgressModel.findOneAndUpdate(
      { user_id: user._id, lesson_id: lesson._id },
      {
        is_completed: true,
        score,
        earned_xp: earnedXp,
        completed_at: new Date(),
      },
      { upsert: true, new: true, runValidators: true }
    );

    unlockedAchievements = await awardXpAndCollectAchievements(user._id, earnedXp);
    await recordLessonCompletion(user._id);
  } else {
    await UserProgressModel.findOneAndUpdate(
      { user_id: user._id, lesson_id: lesson._id },
      {
        is_completed: false,
        score,
        earned_xp: 0,
      },
      { upsert: true, new: true, runValidators: true }
    );
  }

  return {
    totalQuestions,
    correctAnswers,
    score,
    earnedXp,
    currentHearts: heart.current_hearts,
    unlockedAchievements,
  };
}
