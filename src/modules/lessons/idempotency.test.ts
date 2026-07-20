import { after, before, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import mongoose, { Types } from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { UserModel, type UserDocument } from '../auth/model.js';
import { ExerciseModel } from '../exercises/model.js';
import { HeartModel } from '../hearts/model.js';
import { MAX_HEARTS } from '../hearts/service.js';
import { LeaderboardModel } from '../leaderboard/model.js';
import { UserExerciseAnswerModel, UserProgressModel } from '../progress/model.js';
import { LessonModel } from './model.js';
import { ProcessedSubmissionModel } from './processed-submission.model.js';
import { submitLesson } from './service.js';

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
    UserModel.deleteMany({}),
    LessonModel.deleteMany({}),
    ExerciseModel.deleteMany({}),
    HeartModel.deleteMany({}),
    LeaderboardModel.deleteMany({}),
    UserExerciseAnswerModel.deleteMany({}),
    UserProgressModel.deleteMany({}),
    ProcessedSubmissionModel.deleteMany({}),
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

async function createLessonWithExercise() {
  const lesson = await LessonModel.create({
    unit_id: new Types.ObjectId(),
    title: 'Offline lesson',
    order_index: 1,
    xp_reward: 10,
  });
  const exercise = await ExerciseModel.create({
    lesson_id: lesson._id,
    question: 'Say hello',
    exercise_type: 'translate',
    correct_answer: 'hello',
    order_index: 1,
  });
  return { lesson, exercise };
}

async function giveHearts(user: UserDocument) {
  await HeartModel.create({
    user_id: user._id,
    current_hearts: MAX_HEARTS,
    max_hearts: MAX_HEARTS,
    last_refill_at: new Date(),
  });
}

describe('submitLesson idempotency (FR-12)', () => {
  it('nop lai cung client_submission_id chi cham 1 lan, tra ket qua cu', async () => {
    const user = await createUser();
    const { lesson, exercise } = await createLessonWithExercise();
    await giveHearts(user);

    const answers = [{ exerciseId: exercise._id.toString(), userAnswer: 'hello' }];
    const first = await submitLesson(user, lesson._id.toString(), answers, 'sub-1');
    const second = await submitLesson(user, lesson._id.toString(), answers, 'sub-1');

    // Ket qua replay giong het lan dau.
    assert.deepEqual(second, first);
    assert.equal(first.earnedXp, 10);

    // XP chi duoc cong 1 lan.
    const refreshed = await UserModel.findById(user._id).lean();
    assert.equal(refreshed?.total_xp, 10);

    // Khong ghi trung answer / progress / processed record.
    assert.equal(await UserExerciseAnswerModel.countDocuments({ user_id: user._id }), 1);
    assert.equal(await UserProgressModel.countDocuments({ user_id: user._id }), 1);
    assert.equal(await ProcessedSubmissionModel.countDocuments({ user_id: user._id }), 1);
  });

  it('client_submission_id khac nhau duoc cham doc lap', async () => {
    const user = await createUser();
    const { lesson, exercise } = await createLessonWithExercise();
    await giveHearts(user);

    const answers = [{ exerciseId: exercise._id.toString(), userAnswer: 'hello' }];
    await submitLesson(user, lesson._id.toString(), answers, 'sub-1');
    await submitLesson(user, lesson._id.toString(), answers, 'sub-2');

    const refreshed = await UserModel.findById(user._id).lean();
    assert.equal(refreshed?.total_xp, 20);
    assert.equal(await ProcessedSubmissionModel.countDocuments({ user_id: user._id }), 2);
  });

  it('khong co client_submission_id thi hoat dong nhu cu (tuong thich nguoc)', async () => {
    const user = await createUser();
    const { lesson, exercise } = await createLessonWithExercise();
    await giveHearts(user);

    const answers = [{ exerciseId: exercise._id.toString(), userAnswer: 'hello' }];
    const result = await submitLesson(user, lesson._id.toString(), answers);

    assert.equal(result.earnedXp, 10);
    assert.equal(await ProcessedSubmissionModel.countDocuments({}), 0);
  });
});
