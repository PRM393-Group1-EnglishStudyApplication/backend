import { after, before, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import mongoose, { Types } from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { UserProgressModel } from './model.js';
import { getMyLearnedVocabularyCount } from './service.js';
import { LessonVocabularyModel } from '../vocabulary/model.js';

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
    UserProgressModel.deleteMany({}),
    LessonVocabularyModel.deleteMany({}),
  ]);
});

describe('learned vocabulary count', () => {
  it('dem cac tu khong trung trong lesson user da hoan thanh', async () => {
    const userId = new Types.ObjectId();
    const completedLesson = new Types.ObjectId();
    const anotherCompletedLesson = new Types.ObjectId();
    const incompleteLesson = new Types.ObjectId();
    const sharedVocabulary = new Types.ObjectId();

    await UserProgressModel.create([
      {
        user_id: userId,
        lesson_id: completedLesson,
        is_completed: true,
        score: 80,
        earned_xp: 10,
      },
      {
        user_id: userId,
        lesson_id: anotherCompletedLesson,
        is_completed: true,
        score: 90,
        earned_xp: 10,
      },
      {
        user_id: userId,
        lesson_id: incompleteLesson,
        is_completed: false,
        score: 40,
        earned_xp: 0,
      },
    ]);
    await LessonVocabularyModel.create([
      {
        lesson_id: completedLesson,
        vocabulary_id: sharedVocabulary,
      },
      {
        lesson_id: completedLesson,
        vocabulary_id: new Types.ObjectId(),
      },
      {
        lesson_id: anotherCompletedLesson,
        vocabulary_id: sharedVocabulary,
      },
      {
        lesson_id: incompleteLesson,
        vocabulary_id: new Types.ObjectId(),
      },
    ]);

    assert.equal(await getMyLearnedVocabularyCount(userId.toString()), 2);
  });

  it('tra 0 khi user chua hoan thanh lesson', async () => {
    assert.equal(await getMyLearnedVocabularyCount(new Types.ObjectId().toString()), 0);
  });
});
