import { after, before, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import mongoose, { Types } from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { ApiError } from '../../utils/ApiError.js';
import { UserModel, type UserDocument } from '../auth/model.js';
import { LessonModel } from '../lessons/model.js';
import { LeaderboardModel } from '../leaderboard/model.js';
import { UserFavoriteVocabularyModel } from '../favorites/model.js';
import { UserProgressModel } from '../progress/model.js';
import { LessonVocabularyModel, VocabularyModel } from '../vocabulary/model.js';
import { AchievementModel, UserAchievementModel } from '../achievements/model.js';
import { FlashcardDailyXpModel, VocabularyReviewModel } from './model.js';
import { getSession, submitReviews } from './service.js';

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
    LeaderboardModel.deleteMany({}),
    UserFavoriteVocabularyModel.deleteMany({}),
    UserProgressModel.deleteMany({}),
    LessonVocabularyModel.deleteMany({}),
    VocabularyModel.deleteMany({}),
    AchievementModel.deleteMany({}),
    UserAchievementModel.deleteMany({}),
    FlashcardDailyXpModel.deleteMany({}),
    VocabularyReviewModel.deleteMany({}),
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

async function createLesson(): Promise<Types.ObjectId> {
  const lesson = await LessonModel.create({
    unit_id: new Types.ObjectId(),
    title: 'Lesson',
    order_index: 1,
  });
  return lesson._id;
}

async function createVocab(word: string): Promise<Types.ObjectId> {
  const vocab = await VocabularyModel.create({ word, meaning: `${word}-nghia` });
  return vocab._id;
}

async function linkLessonVocab(lessonId: Types.ObjectId, vocabId: Types.ObjectId): Promise<void> {
  await LessonVocabularyModel.create({ lesson_id: lessonId, vocabulary_id: vocabId });
}

async function markLessonCompleted(userId: Types.ObjectId, lessonId: Types.ObjectId): Promise<void> {
  await UserProgressModel.create({
    user_id: userId,
    lesson_id: lessonId,
    is_completed: true,
    score: 100,
    earned_xp: 10,
  });
}

async function createDueReview(
  userId: Types.ObjectId,
  vocabId: Types.ObjectId,
  daysAgo: number,
  box = 1
): Promise<void> {
  const past = new Date(Date.now() - daysAgo * 24 * 60 * 60 * 1000);
  await VocabularyReviewModel.create({
    user_id: userId,
    vocabulary_id: vocabId,
    box,
    next_review_at: past,
    last_result: 'unknown',
    review_count: 1,
    updated_at: past,
  });
}

describe('flashcards.getSession - nguon due', () => {
  it('khong co the den han nhung con the moi -> phien toan the moi, toi da 10', async () => {
    const user = await createUser();
    const lessonId = await createLesson();
    await markLessonCompleted(user._id, lessonId);
    for (let i = 0; i < 12; i += 1) {
      const vocabId = await createVocab(`word${i}`);
      await linkLessonVocab(lessonId, vocabId);
    }

    const session = await getSession(user._id.toString(), 'due');

    assert.equal(session.cards.length, 10);
    assert.ok(session.cards.every((c) => c.is_new === true && c.box === 1));
    assert.equal(session.counts.due, 0);
    assert.equal(session.counts.new, 12);
  });

  it('uu tien the den han (cu nhat truoc), bu the moi cho du 20 the', async () => {
    const user = await createUser();
    const lessonId = await createLesson();
    await markLessonCompleted(user._id, lessonId);

    // 5 the den han, tao theo thu tu ngau nhien nhung khac nhau ve "do cu"
    const dueVocabIds: Types.ObjectId[] = [];
    for (let i = 0; i < 5; i += 1) {
      const vocabId = await createVocab(`due${i}`);
      dueVocabIds.push(vocabId);
      await createDueReview(user._id, vocabId, i + 1); // cang lon i cang cu (qua han lau hon)
    }

    // 15 tu moi (chua on) tu lesson da hoan thanh
    for (let i = 0; i < 15; i += 1) {
      const vocabId = await createVocab(`new${i}`);
      await linkLessonVocab(lessonId, vocabId);
    }

    const session = await getSession(user._id.toString(), 'due');

    assert.equal(session.counts.due, 5);
    assert.equal(session.counts.new, 15);
    // 5 the den han + toi da 10 the moi bu vao = 15 (< 20 nen khong bi cat further)
    assert.equal(session.cards.length, 15);

    const dueCardsInSession = session.cards.filter((c) => !c.is_new);
    assert.equal(dueCardsInSession.length, 5);
    // The qua han lau nhat (i=4, due4) phai dung dau danh sach
    assert.equal(dueCardsInSession[0]!.vocabulary_id, dueVocabIds[4]!.toString());
  });

  it('gioi han tong phien toi da 20 the khi so the den han > 20', async () => {
    const user = await createUser();
    for (let i = 0; i < 25; i += 1) {
      const vocabId = await createVocab(`due${i}`);
      await createDueReview(user._id, vocabId, i + 1);
    }

    const session = await getSession(user._id.toString(), 'due');

    assert.equal(session.cards.length, 20);
    assert.equal(session.counts.due, 25);
  });

  it('bo qua record mo coi khi tu vung da bi xoa', async () => {
    const user = await createUser();
    const vocabId = await createVocab('ghost');
    await createDueReview(user._id, vocabId, 1);
    await VocabularyModel.findByIdAndDelete(vocabId);

    const session = await getSession(user._id.toString(), 'due');

    assert.equal(session.cards.length, 0);
  });
});

describe('flashcards.getSession - nguon favorites', () => {
  it('chi chua tu trong danh sach yeu thich cua dung user', async () => {
    const user = await createUser();
    const otherUser = await createUser();
    const favVocab1 = await createVocab('fav1');
    const favVocab2 = await createVocab('fav2');
    const notFav = await createVocab('notfav');

    await UserFavoriteVocabularyModel.create({ user_id: user._id, vocabulary_id: favVocab1 });
    await UserFavoriteVocabularyModel.create({ user_id: user._id, vocabulary_id: favVocab2 });
    await UserFavoriteVocabularyModel.create({ user_id: otherUser._id, vocabulary_id: notFav });

    const session = await getSession(user._id.toString(), 'favorites');

    assert.equal(session.cards.length, 2);
    const ids = session.cards.map((c) => c.vocabulary_id).sort();
    assert.deepEqual(ids, [favVocab1.toString(), favVocab2.toString()].sort());
  });
});

describe('flashcards.getSession - nguon lesson', () => {
  it('nem 400 khi thieu lessonId', async () => {
    const user = await createUser();
    await assert.rejects(
      () => getSession(user._id.toString(), 'lesson'),
      (err) => err instanceof ApiError && err.statusCode === 400
    );
  });

  it('chi chua tu cua lesson duoc chon, ke ca lesson chua hoan thanh', async () => {
    const user = await createUser();
    const lessonId = await createLesson(); // khong markLessonCompleted
    const vocab1 = await createVocab('l1');
    const vocab2 = await createVocab('l2');
    await linkLessonVocab(lessonId, vocab1);
    await linkLessonVocab(lessonId, vocab2);

    const session = await getSession(user._id.toString(), 'lesson', lessonId.toString());

    assert.equal(session.cards.length, 2);
  });
});

describe('flashcards.submitReviews - Leitner + luu DB', () => {
  it('the moi vuot phai -> tao record box 2, next_review_at +2 ngay 04:00 UTC', async () => {
    const user = await createUser();
    const vocabId = await createVocab('went');

    const result = await submitReviews(user._id.toString(), [
      { vocabulary_id: vocabId.toString(), result: 'known' },
    ]);

    assert.equal(result.updated.length, 1);
    assert.equal(result.updated[0]!.box, 2);

    const stored = await VocabularyReviewModel.findOne({ user_id: user._id, vocabulary_id: vocabId }).lean();
    assert.ok(stored);
    assert.equal(stored!.box, 2);
    assert.equal(stored!.last_result, 'known');
    assert.equal(stored!.review_count, 1);
    assert.equal(stored!.next_review_at.getUTCHours(), 4);
  });

  it('nem 400 khi vocabulary_id sai dinh dang', async () => {
    const user = await createUser();
    await assert.rejects(
      () => submitReviews(user._id.toString(), [{ vocabulary_id: 'not-an-objectid', result: 'known' }]),
      (err) => err instanceof ApiError && err.statusCode === 400
    );
  });

  it('bo qua vocabulary_id khong ton tai - khong tao record, khong tinh XP', async () => {
    const user = await createUser();
    const realVocab = await createVocab('real');
    const fakeId = new Types.ObjectId().toString();

    const result = await submitReviews(user._id.toString(), [
      { vocabulary_id: realVocab.toString(), result: 'known' },
      { vocabulary_id: fakeId, result: 'known' },
    ]);

    assert.equal(result.updated.length, 1);
    assert.equal(result.updated[0]!.vocabulary_id, realVocab.toString());

    const fakeRecord = await VocabularyReviewModel.findOne({ user_id: user._id, vocabulary_id: fakeId }).lean();
    assert.equal(fakeRecord, null);
  });

  it('undo (GR-7): 2 review cung vocabulary_id trong 1 lo -> chi ghi ket qua cuoi, review_count +1', async () => {
    const user = await createUser();
    const vocabId = await createVocab('went');

    const result = await submitReviews(user._id.toString(), [
      { vocabulary_id: vocabId.toString(), result: 'unknown' },
      { vocabulary_id: vocabId.toString(), result: 'known' }, // undo swipe truoc, sua thanh known
    ]);

    assert.equal(result.updated.length, 1);
    assert.equal(result.updated[0]!.box, 2); // known tu the moi -> box 2, khong phai unknown->box1

    const stored = await VocabularyReviewModel.findOne({ user_id: user._id, vocabulary_id: vocabId }).lean();
    assert.equal(stored!.last_result, 'known');
    assert.equal(stored!.review_count, 1); // dedupe -> chi 1 luot on duoc ghi, khong phai 2
  });
});

describe('flashcards.submitReviews - XP (GR-6)', () => {
  async function reviewNDistinctCards(user: UserDocument, count: number) {
    const reviews = [];
    for (let i = 0; i < count; i += 1) {
      const vocabId = await createVocab(`xp-word-${i}-${new Types.ObjectId().toString()}`);
      reviews.push({ vocabulary_id: vocabId.toString(), result: 'known' as const });
    }
    return submitReviews(user._id.toString(), reviews);
  }

  it('phien >= 10 the -> +5 XP', async () => {
    const user = await createUser();
    const result = await reviewNDistinctCards(user, 10);
    assert.equal(result.earned_xp, 5);
    assert.equal(result.daily_xp_remaining, 15);
  });

  it('phien < 10 the -> +2 XP', async () => {
    const user = await createUser();
    const result = await reviewNDistinctCards(user, 5);
    assert.equal(result.earned_xp, 2);
    assert.equal(result.daily_xp_remaining, 18);
  });

  it('cong don total_xp cua User va Leaderboard tuan (tai dung awardXpAndCollectAchievements)', async () => {
    const user = await createUser();
    await reviewNDistinctCards(user, 10);

    const updatedUser = await UserModel.findById(user._id);
    assert.equal(updatedUser?.total_xp, 5);

    const leaderboard = await LeaderboardModel.findOne({ user_id: user._id });
    assert.equal(leaderboard?.xp, 5);
  });

  it('khong vuot qua 20 XP/ngay tu flashcard du on nhieu phien lien tiep', async () => {
    const user = await createUser();

    const r1 = await reviewNDistinctCards(user, 10); // +5, con 15
    const r2 = await reviewNDistinctCards(user, 10); // +5, con 10
    const r3 = await reviewNDistinctCards(user, 10); // +5, con 5
    const r4 = await reviewNDistinctCards(user, 10); // +5, con 0 (dat cap)
    const r5 = await reviewNDistinctCards(user, 10); // +0, da het quota ngay

    assert.deepEqual(
      [r1.earned_xp, r2.earned_xp, r3.earned_xp, r4.earned_xp, r5.earned_xp],
      [5, 5, 5, 5, 0]
    );
    assert.equal(r5.daily_xp_remaining, 0);

    const updatedUser = await UserModel.findById(user._id);
    assert.equal(updatedUser?.total_xp, 20); // 5+5+5+5+0, khong vuot 20
  });

  it('nhieu request cung luc trong ngay khong bao gio vuot cap 20 XP (chong TOCTOU)', async () => {
    const user = await createUser();

    // 8 request gui dong thoi, moi request 10 the -> de xuat +5 XP/request (tong de xuat 40, cap chi cho 20)
    const results = await Promise.all(
      Array.from({ length: 8 }, () => reviewNDistinctCards(user, 10))
    );

    const totalEarned = results.reduce((sum, r) => sum + r.earned_xp, 0);
    assert.equal(totalEarned, 20);
    assert.ok(results.every((r) => r.earned_xp >= 0)); // khong bao gio am

    const updatedUser = await UserModel.findById(user._id);
    assert.equal(updatedUser?.total_xp, 20);

    const dailyRecord = await FlashcardDailyXpModel.findOne({ user_id: user._id }).lean();
    assert.equal(dailyRecord?.xp, 20); // gia tri luu DB cung khong vuot cap
  });
});
