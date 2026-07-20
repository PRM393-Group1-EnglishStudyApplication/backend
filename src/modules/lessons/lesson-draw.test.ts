import { after, before, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import mongoose, { Types } from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { ApiError } from '../../utils/ApiError.js';
import { UserModel, type UserDocument } from '../auth/model.js';
import { ExerciseModel, type ExerciseLevel } from '../exercises/model.js';
import { HeartModel } from '../hearts/model.js';
import { MAX_HEARTS } from '../hearts/service.js';
import { UserExerciseAnswerModel, UserProgressModel } from '../progress/model.js';
import { composeDraw, LESSON_DRAW_SIZE, PACK_MIX } from '../practice/composition.js';
import { LessonModel } from './model.js';
import { drawLessonExercises, getLessonDetail, submitLesson } from './service.js';

let memoryServer: MongoMemoryServer;

before(async () => {
  memoryServer = await MongoMemoryServer.create();
  await mongoose.connect(memoryServer.getUri());
});

after(async () => {
  await mongoose.disconnect();
  await memoryServer.stop();
});

beforeEach(async () => {
  await Promise.all([
    HeartModel.deleteMany({}),
    UserModel.deleteMany({}),
    LessonModel.deleteMany({}),
    ExerciseModel.deleteMany({}),
    UserExerciseAnswerModel.deleteMany({}),
    UserProgressModel.deleteMany({}),
  ]);
});

async function createUser(): Promise<UserDocument> {
  return UserModel.create({
    email: `${new Types.ObjectId().toString()}@example.com`,
    role: 'student',
    total_xp: 0,
    current_level: 'beginner',
    streak_count: 0,
  });
}

async function createUserWithHearts(): Promise<UserDocument> {
  const user = await createUser();
  await HeartModel.create({
    user_id: user._id,
    current_hearts: MAX_HEARTS,
    max_hearts: MAX_HEARTS,
    last_refill_at: new Date(),
  });
  return user;
}

async function createLessonWithExercises(counts: Record<ExerciseLevel, number>) {
  const lesson = await LessonModel.create({
    unit_id: new Types.ObjectId(),
    title: 'Draw lesson',
    order_index: 1,
    xp_reward: 10,
  });

  let orderIndex = 0;
  const levels: ExerciseLevel[] = ['easy', 'medium', 'hard'];
  const exercises = [];
  for (const level of levels) {
    for (let i = 0; i < counts[level]; i += 1) {
      orderIndex += 1;
      exercises.push(
        await ExerciseModel.create({
          lesson_id: lesson._id,
          question: `Question ${level} ${i}`,
          exercise_type: 'translate',
          level,
          correct_answer: `answer-${level}-${i}`,
          order_index: orderIndex,
        })
      );
    }
  }

  return { lesson, exercises };
}

describe('composeDraw', () => {
  it('lay dung ti le khi du cau moi level', () => {
    const take = composeDraw({ easy: 16, medium: 16, hard: 16 }, LESSON_DRAW_SIZE, PACK_MIX);
    assert.deepEqual(take, { easy: 5, medium: 3, hard: 2 });
  });

  it('bu phan thieu tu level de hon', () => {
    const take = composeDraw({ easy: 8, medium: 8, hard: 0 }, LESSON_DRAW_SIZE, PACK_MIX);
    assert.deepEqual(take, { easy: 7, medium: 3, hard: 0 });
  });

  it('don het ve mot level khi cac level khac trong', () => {
    const take = composeDraw({ easy: 10, medium: 0, hard: 0 }, LESSON_DRAW_SIZE, PACK_MIX);
    assert.deepEqual(take, { easy: 10, medium: 0, hard: 0 });
  });
});

describe('drawLessonExercises', () => {
  it('tra het bai it cau', () => {
    const pool = [
      { level: 'easy' as const, id: 1 },
      { level: 'medium' as const, id: 2 },
      { level: 'hard' as const, id: 3 },
    ];
    const drawn = drawLessonExercises(pool);
    assert.equal(drawn.length, 3);
    assert.deepEqual(new Set(drawn.map((e) => e.id)), new Set([1, 2, 3]));
  });

  it('rut 10 cau theo ti le do kho tu pool lon', () => {
    const pool = [];
    let id = 0;
    for (const [level, count] of [['easy', 6], ['medium', 5], ['hard', 4]] as const) {
      for (let i = 0; i < count; i += 1) {
        id += 1;
        pool.push({ level: level as ExerciseLevel, id });
      }
    }

    const drawn = drawLessonExercises(pool);
    assert.equal(drawn.length, LESSON_DRAW_SIZE);
    assert.equal(new Set(drawn.map((e) => e.id)).size, LESSON_DRAW_SIZE);
    assert.equal(drawn.filter((e) => e.level === 'easy').length, 5);
    assert.equal(drawn.filter((e) => e.level === 'medium').length, 3);
    assert.equal(drawn.filter((e) => e.level === 'hard').length, 2);
  });
});

describe('getLessonDetail draw', () => {
  it('bai lon tra ve 10 cau kem options, moi lan mot bo khac nhau', async () => {
    const { lesson } = await createLessonWithExercises({ easy: 6, medium: 5, hard: 4 });

    const detail = await getLessonDetail(lesson._id.toString());
    assert.equal(detail.exercises.length, LESSON_DRAW_SIZE);
    assert.equal(detail.exercises.filter((e) => e.level === 'easy').length, 5);
    assert.equal(detail.exercises.filter((e) => e.level === 'medium').length, 3);
    assert.equal(detail.exercises.filter((e) => e.level === 'hard').length, 2);
    for (const exercise of detail.exercises) {
      assert.ok(Array.isArray(exercise.options));
    }
  });

  it('bai nho tra het cau', async () => {
    const { lesson } = await createLessonWithExercises({ easy: 1, medium: 1, hard: 1 });

    const detail = await getLessonDetail(lesson._id.toString());
    assert.equal(detail.exercises.length, 3);
  });
});

describe('submitLesson subset scoring', () => {
  it('cham diem dung theo so cau da nop', async () => {
    const user = await createUserWithHearts();
    const { lesson, exercises } = await createLessonWithExercises({ easy: 6, medium: 5, hard: 4 });

    const subset = exercises.slice(0, 5);
    const answers = subset.map((exercise, index) => ({
      exerciseId: exercise._id.toString(),
      // 4 dung, 1 sai -> 80 diem, qua bai
      userAnswer: index === 0 ? 'wrong' : exercise.correct_answer,
    }));

    const result = await submitLesson(user, lesson._id.toString(), answers);
    assert.equal(result.totalQuestions, 5);
    assert.equal(result.correctAnswers, 4);
    assert.equal(result.score, 80);
    assert.equal(result.earnedXp, 10);
    assert.equal(result.currentHearts, MAX_HEARTS - 1);

    const progress = await UserProgressModel.findOne({ user_id: user._id, lesson_id: lesson._id }).lean();
    assert.equal(progress?.is_completed, true);
    const refreshedUser = await UserModel.findById(user._id).lean();
    assert.equal(refreshedUser?.streak_count, 1);
  });

  it('khong tang streak khi chua hoan thanh lesson', async () => {
    const user = await createUserWithHearts();
    const { lesson, exercises } = await createLessonWithExercises({ easy: 1, medium: 0, hard: 0 });

    const result = await submitLesson(user, lesson._id.toString(), [
      { exerciseId: exercises[0]._id.toString(), userAnswer: 'wrong' },
    ]);

    assert.equal(result.score, 0);
    const refreshedUser = await UserModel.findById(user._id).lean();
    assert.equal(refreshedUser?.streak_count, 0);
    assert.equal(refreshedUser?.last_streak_at, undefined);
  });

  it('tu choi exerciseId cua lesson khac', async () => {
    const user = await createUserWithHearts();
    const { lesson } = await createLessonWithExercises({ easy: 1, medium: 1, hard: 1 });
    const { exercises: otherExercises } = await createLessonWithExercises({ easy: 1, medium: 0, hard: 0 });

    await assert.rejects(
      () =>
        submitLesson(user, lesson._id.toString(), [
          { exerciseId: otherExercises[0]._id.toString(), userAnswer: 'hello' },
        ]),
      (error) => error instanceof ApiError && error.statusCode === 400
    );
  });

  it('tu choi exerciseId trung lap', async () => {
    const user = await createUserWithHearts();
    const { lesson, exercises } = await createLessonWithExercises({ easy: 1, medium: 1, hard: 1 });

    await assert.rejects(
      () =>
        submitLesson(user, lesson._id.toString(), [
          { exerciseId: exercises[0]._id.toString(), userAnswer: exercises[0].correct_answer },
          { exerciseId: exercises[0]._id.toString(), userAnswer: exercises[0].correct_answer },
        ]),
      (error) => error instanceof ApiError && error.statusCode === 400
    );
  });

  it('tu choi danh sach rong', async () => {
    const user = await createUserWithHearts();
    const { lesson } = await createLessonWithExercises({ easy: 1, medium: 1, hard: 1 });

    await assert.rejects(
      () => submitLesson(user, lesson._id.toString(), []),
      (error) => error instanceof ApiError && error.statusCode === 400
    );
  });

  it('nop du ca bai van hoat dong nhu cu', async () => {
    const user = await createUserWithHearts();
    const { lesson, exercises } = await createLessonWithExercises({ easy: 1, medium: 1, hard: 1 });

    const answers = exercises.map((exercise) => ({
      exerciseId: exercise._id.toString(),
      userAnswer: exercise.correct_answer,
    }));

    const result = await submitLesson(user, lesson._id.toString(), answers);
    assert.equal(result.totalQuestions, 3);
    assert.equal(result.correctAnswers, 3);
    assert.equal(result.score, 100);
    assert.equal(result.earnedXp, 10);
  });
});
