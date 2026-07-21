import { after, before, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import mongoose, { Types } from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { UserModel, type UserDocument } from '../auth/model.js';
import { ReminderSettingModel } from '../notifications/model.js';
import { recordLessonCompletion, refreshExpiredStreak } from './service.js';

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
  await Promise.all([UserModel.deleteMany({}), ReminderSettingModel.deleteMany({})]);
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

describe('lesson completion streak', () => {
  it('chi tang mot lan trong cung ngay va tang tiep vao ngay ke', async () => {
    const user = await createUser();

    assert.equal(
      await recordLessonCompletion(user._id, new Date('2026-06-13T08:00:00.000Z')),
      1
    );
    assert.equal(
      await recordLessonCompletion(user._id, new Date('2026-06-13T20:00:00.000Z')),
      1
    );
    assert.equal(
      await recordLessonCompletion(user._id, new Date('2026-06-14T07:00:00.000Z')),
      2
    );
  });

  it('bo lo mot ngay thi streak het han va bai tiep theo bat dau lai tu 1', async () => {
    const user = await createUser();
    await recordLessonCompletion(user._id, new Date('2026-06-13T08:00:00.000Z'));

    const expired = await refreshExpiredStreak(
      user._id,
      new Date('2026-06-15T00:01:00.000Z')
    );
    assert.equal(expired?.streak_count, 0);

    assert.equal(
      await recordLessonCompletion(user._id, new Date('2026-06-15T08:00:00.000Z')),
      1
    );
  });

  it('giu streak trong suot ngay ke tiep de user con co the hoc tiep', async () => {
    const user = await createUser();
    await recordLessonCompletion(user._id, new Date('2026-06-13T08:00:00.000Z'));

    const current = await refreshExpiredStreak(
      user._id,
      new Date('2026-06-14T23:59:00.000Z')
    );
    assert.equal(current?.streak_count, 1);
  });

  it('tinh ngay theo mui gio trong reminder setting', async () => {
    const user = await createUser();
    await ReminderSettingModel.create({
      user_id: user._id,
      enabled: true,
      time: '19:00',
      days: [],
      tz_offset_minutes: 420,
    });

    assert.equal(
      await recordLessonCompletion(user._id, new Date('2026-06-13T16:30:00.000Z')),
      1
    );
    // Van la ngay 13 theo UTC, nhung da sang ngay 14 theo UTC+7.
    assert.equal(
      await recordLessonCompletion(user._id, new Date('2026-06-13T17:30:00.000Z')),
      2
    );
  });

  it('hai bai hoan thanh dong thoi khong lam streak tang hai lan', async () => {
    const user = await createUser();
    const now = new Date('2026-06-13T08:00:00.000Z');

    await Promise.all([
      recordLessonCompletion(user._id, now),
      recordLessonCompletion(user._id, now),
    ]);

    const refreshed = await UserModel.findById(user._id).lean();
    assert.equal(refreshed?.streak_count, 1);
  });
});
