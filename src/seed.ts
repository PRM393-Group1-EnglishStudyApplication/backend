import { createHash } from 'node:crypto';
import mongoose, { Types, type ClientSession } from 'mongoose';
import { connectDB, disconnectDB } from './config/database.js';
import { logger } from './config/logger.js';
import { AchievementModel, UserAchievementModel, type IAchievement } from './modules/achievements/model.js';
import { UserModel } from './modules/auth/model.js';
import { CourseModel, type ICourse } from './modules/courses/model.js';
import {
  ExerciseModel,
  ExerciseOptionModel,
  type IExercise,
  type IExerciseOption,
} from './modules/exercises/model.js';
import { UserFavoriteVocabularyModel } from './modules/favorites/model.js';
import { HeartModel } from './modules/hearts/model.js';
import { LeaderboardModel } from './modules/leaderboard/model.js';
import { LessonModel, type ILesson } from './modules/lessons/model.js';
import { ProcessedSubmissionModel } from './modules/lessons/processed-submission.model.js';
import { MatchResultModel } from './modules/multiplayer/model.js';
import { PracticeAttemptModel } from './modules/practice/model.js';
import { UserExerciseAnswerModel, UserProgressModel } from './modules/progress/model.js';
import { UnitModel, type IUnit } from './modules/units/model.js';
import {
  LessonVocabularyModel,
  VocabularyModel,
  type ILessonVocabulary,
  type IVocabulary,
} from './modules/vocabulary/model.js';
import { englishCurriculum } from './seed-data/curriculum.generated.js';
import { buildLessonExercises } from './seed-data/exercise-builder.js';
import { validateCurriculum, type CurriculumStats } from './seed-data/validator.js';

type WithId<T> = T & { _id: Types.ObjectId };

interface SeedDocuments {
  courses: WithId<ICourse>[];
  units: WithId<IUnit>[];
  lessons: WithId<ILesson>[];
  vocabulary: WithId<IVocabulary>[];
  lessonVocabulary: WithId<ILessonVocabulary>[];
  exercises: WithId<IExercise>[];
  options: WithId<IExerciseOption>[];
  achievements: WithId<IAchievement>[];
}

const achievements: IAchievement[] = [
  { name: 'First Steps', description: 'Hoàn thành cột mốc 10 XP đầu tiên.', required_xp: 10 },
  { name: 'Rising Learner', description: 'Tích lũy 100 XP.', required_xp: 100 },
  { name: 'Dedicated Student', description: 'Tích lũy 250 XP.', required_xp: 250 },
  { name: 'XP Explorer', description: 'Tích lũy 500 XP.', required_xp: 500 },
  { name: 'Thousand Club', description: 'Tích lũy 1.000 XP.', required_xp: 1000 },
  { name: 'English Enthusiast', description: 'Tích lũy 2.000 XP.', required_xp: 2000 },
  { name: 'Language Master', description: 'Tích lũy 3.000 XP.', required_xp: 3000 },
];

function buildDocuments(): SeedDocuments {
  const documents: SeedDocuments = {
    courses: [],
    units: [],
    lessons: [],
    vocabulary: [],
    lessonVocabulary: [],
    exercises: [],
    options: [],
    achievements: achievements.map((achievement) => ({ _id: new Types.ObjectId(), ...achievement })),
  };

  for (const course of englishCurriculum) {
    const courseId = new Types.ObjectId();
    documents.courses.push({
      _id: courseId,
      title: course.title,
      description: course.description,
      language_id: course.languageId,
      target_level: course.targetLevel,
    });

    course.units.forEach((unit, unitIndex) => {
      const unitId = new Types.ObjectId();
      documents.units.push({
        _id: unitId,
        course_id: courseId,
        title: unit.title,
        order_index: unitIndex + 1,
      });

      unit.lessons.forEach((lesson, lessonIndex) => {
        const lessonId = new Types.ObjectId();
        documents.lessons.push({
          _id: lessonId,
          unit_id: unitId,
          title: lesson.title,
          order_index: lessonIndex + 1,
          xp_reward: course.xpReward,
        });

        for (const item of lesson.vocabulary) {
          const vocabularyId = new Types.ObjectId();
          documents.vocabulary.push({
            _id: vocabularyId,
            word: item.word,
            meaning: item.meaning,
            pronunciation: item.pronunciation,
            example_sentence: item.exampleSentence,
            ...(item.imageUrl ? { image_url: item.imageUrl } : {}),
          });
          documents.lessonVocabulary.push({
            _id: new Types.ObjectId(),
            lesson_id: lessonId,
            vocabulary_id: vocabularyId,
          });
        }

        for (const exercise of buildLessonExercises(lesson)) {
          const exerciseId = new Types.ObjectId();
          documents.exercises.push({
            _id: exerciseId,
            lesson_id: lessonId,
            question: exercise.question,
            exercise_type: exercise.exerciseType,
            level: exercise.level,
            correct_answer: exercise.correctAnswer,
            order_index: exercise.orderIndex,
          });
          for (const option of exercise.options) {
            documents.options.push({
              _id: new Types.ObjectId(),
              exercise_id: exerciseId,
              option_text: option.optionText,
              is_correct: option.isCorrect,
              order_index: option.orderIndex,
            });
          }
        }
      });
    });
  }

  return documents;
}

function userFingerprint(
  users: ReadonlyArray<{ _id: unknown; clerk_user_id?: string; email: string }>
): string {
  const identities = users
    .map((user) => `${String(user._id)}|${user.clerk_user_id ?? ''}|${user.email.toLowerCase()}`)
    .sort()
    .join('\n');
  return createHash('sha256').update(identities).digest('hex');
}

async function runPool<T>(items: T[], concurrency: number, worker: (item: T) => Promise<void>): Promise<void> {
  let nextIndex = 0;
  async function run(): Promise<void> {
    while (nextIndex < items.length) {
      const item = items[nextIndex];
      nextIndex += 1;
      await worker(item);
    }
  }
  await Promise.all(Array.from({ length: concurrency }, () => run()));
}

async function verifyPublicImages(): Promise<void> {
  const urls = englishCurriculum.flatMap((course) =>
    course.units.flatMap((unit) =>
      unit.lessons.flatMap((lesson) => lesson.vocabulary.map((item) => item.imageUrl).filter(Boolean))
    )
  ) as string[];

  if (urls.length !== 192 || new Set(urls).size !== 192) {
    throw new Error(`Image preflight expected 192 unique URLs, got ${urls.length}.`);
  }

  await runPool(urls, 12, async (url) => {
    const response = await fetch(url, { method: 'HEAD', signal: AbortSignal.timeout(15_000) });
    if (!response.ok || response.headers.get('content-type')?.split(';')[0] !== 'image/webp') {
      throw new Error(`Image preflight failed (${response.status}) for ${url}`);
    }
  });
}

async function resetLearningData(session: ClientSession): Promise<void> {
  await ProcessedSubmissionModel.deleteMany({}, { session });
  await UserExerciseAnswerModel.deleteMany({}, { session });
  await UserProgressModel.deleteMany({}, { session });
  await PracticeAttemptModel.deleteMany({}, { session });
  await UserFavoriteVocabularyModel.deleteMany({}, { session });
  await UserAchievementModel.deleteMany({}, { session });
  await LeaderboardModel.deleteMany({}, { session });
  await MatchResultModel.deleteMany({}, { session });
  await HeartModel.deleteMany({}, { session });
  await ExerciseOptionModel.deleteMany({}, { session });
  await ExerciseModel.deleteMany({}, { session });
  await LessonVocabularyModel.deleteMany({}, { session });
  await VocabularyModel.deleteMany({}, { session });
  await LessonModel.deleteMany({}, { session });
  await UnitModel.deleteMany({}, { session });
  await CourseModel.deleteMany({}, { session });
  await AchievementModel.deleteMany({}, { session });
}

async function insertCurriculum(documents: SeedDocuments, session: ClientSession): Promise<void> {
  await CourseModel.insertMany(documents.courses, { session });
  await UnitModel.insertMany(documents.units, { session });
  await LessonModel.insertMany(documents.lessons, { session });
  await VocabularyModel.insertMany(documents.vocabulary, { session });
  await LessonVocabularyModel.insertMany(documents.lessonVocabulary, { session });
  await ExerciseModel.insertMany(documents.exercises, { session });
  await ExerciseOptionModel.insertMany(documents.options, { session });
  await AchievementModel.insertMany(documents.achievements, { session });
}

async function verifyDatabaseCounts(stats: CurriculumStats, session: ClientSession): Promise<void> {
  const counts = {
    courses: await CourseModel.countDocuments({}, { session }),
    units: await UnitModel.countDocuments({}, { session }),
    lessons: await LessonModel.countDocuments({}, { session }),
    vocabulary: await VocabularyModel.countDocuments({}, { session }),
    exercises: await ExerciseModel.countDocuments({}, { session }),
    options: await ExerciseOptionModel.countDocuments({}, { session }),
    achievements: await AchievementModel.countDocuments({}, { session }),
  };

  for (const key of ['courses', 'units', 'lessons', 'vocabulary', 'exercises', 'options'] as const) {
    if (counts[key] !== stats[key]) throw new Error(`Database count mismatch for ${key}: ${counts[key]} != ${stats[key]}`);
  }
  if (counts.achievements !== achievements.length) {
    throw new Error(`Database count mismatch for achievements: ${counts.achievements} != ${achievements.length}`);
  }
}

async function main(): Promise<void> {
  const stats = validateCurriculum(englishCurriculum);
  await verifyPublicImages();
  const documents = buildDocuments();
  const expectedDatabase = process.env.SEED_EXPECTED_DATABASE || 'test';
  const expectedUserCount = Number(process.env.SEED_EXPECTED_USER_COUNT ?? 5);

  if (!Number.isInteger(expectedUserCount) || expectedUserCount < 0) {
    throw new Error('SEED_EXPECTED_USER_COUNT must be a non-negative integer.');
  }

  await connectDB();
  const databaseName = mongoose.connection.db?.databaseName;
  if (databaseName !== expectedDatabase) {
    throw new Error(`Seed safety check refused database "${databaseName ?? 'unknown'}"; expected "${expectedDatabase}".`);
  }

  const usersBefore = await UserModel.find().select('_id clerk_user_id email').lean();
  if (usersBefore.length !== expectedUserCount) {
    throw new Error(`Seed safety check expected ${expectedUserCount} existing users, found ${usersBefore.length}.`);
  }
  const fingerprintBefore = userFingerprint(usersBefore);
  const session = await mongoose.startSession();

  try {
    await session.withTransaction(async () => {
      await resetLearningData(session);
      await UserModel.updateMany(
        {},
        {
          $set: { total_xp: 0, streak_count: 0 },
          $unset: { last_streak_at: '' },
        },
        { session }
      );
      await insertCurriculum(documents, session);
      await verifyDatabaseCounts(stats, session);

      const usersAfter = await UserModel.find().select('_id clerk_user_id email').session(session).lean();
      if (usersAfter.length !== usersBefore.length || userFingerprint(usersAfter) !== fingerprintBefore) {
        throw new Error('User identity fingerprint changed during seed; transaction will be rolled back.');
      }
    });
  } finally {
    await session.endSession();
  }

  logger.info(`Seed completed on database ${expectedDatabase}: ${JSON.stringify({ ...stats, achievements: achievements.length, users: usersBefore.length })}`);
  logger.info(`Preserved user fingerprint: ${fingerprintBefore.slice(0, 12)}`);
}

main()
  .catch((error) => {
    logger.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await disconnectDB();
  });
