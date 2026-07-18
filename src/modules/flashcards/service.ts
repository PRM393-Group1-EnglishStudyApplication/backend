import { Types } from 'mongoose';
import { ApiError } from '../../utils/ApiError.js';
import { toObjectId } from '../../utils/mongo.js';
import { awardXpAndCollectAchievements } from '../lessons/rewards.js';
import { UserFavoriteVocabularyModel } from '../favorites/model.js';
import { UserProgressModel } from '../progress/model.js';
import { LessonVocabularyModel, VocabularyModel, type IVocabulary } from '../vocabulary/model.js';
import { applyLeitnerReview } from './leitner.js';
import { FlashcardDailyXpModel, VocabularyReviewModel, type FlashcardResult, type IVocabularyReview } from './model.js';

export const flashcardSources = ['due', 'favorites', 'lesson'] as const;
export type FlashcardSource = (typeof flashcardSources)[number];

const SESSION_CARD_CAP = 20;
const NEW_CARD_CAP = 10;

const XP_HIGH_THRESHOLD_CARDS = 10;
const XP_HIGH_REWARD = 5;
const XP_LOW_REWARD = 2;
const DAILY_XP_CAP = 20;

export interface FlashcardCard {
  vocabulary_id: string;
  word: string;
  pronunciation?: string;
  meaning: string;
  example_sentence?: string;
  box: number;
  is_new: boolean;
}

type VocabularyDoc = IVocabulary & { _id: Types.ObjectId };

function toCard(vocab: VocabularyDoc, review?: IVocabularyReview): FlashcardCard {
  return {
    vocabulary_id: vocab._id.toString(),
    word: vocab.word,
    pronunciation: vocab.pronunciation || undefined,
    meaning: vocab.meaning,
    example_sentence: vocab.example_sentence || undefined,
    box: review?.box ?? 1,
    is_new: !review,
  };
}

// GET /api/flashcards/session - §7. cards: bo the cho nguon duoc chon; counts: thong ke tong quan (khong phu thuoc nguon)
export async function getSession(userId: string, source: FlashcardSource, lessonId?: string) {
  const userObjectId = toObjectId(userId, 'userId');
  const now = new Date();

  const allReviews = await VocabularyReviewModel.find({ user_id: userObjectId }).lean();
  const reviewByVocab = new Map(allReviews.map((r) => [r.vocabulary_id.toString(), r]));

  const boxes: Record<string, number> = { '1': 0, '2': 0, '3': 0, '4': 0, '5': 0 };
  let dueCount = 0;
  for (const review of allReviews) {
    boxes[String(review.box)] = (boxes[String(review.box)] ?? 0) + 1;
    if (review.next_review_at <= now) {
      dueCount += 1;
    }
  }

  // "The moi" cho GR-4: tu cua cac lesson user da hoan thanh, chua tung co review
  const completedLessonIds = (
    await UserProgressModel.find({ user_id: userObjectId, is_completed: true }).select('lesson_id').lean()
  ).map((p) => p.lesson_id);
  const completedVocabLinks = completedLessonIds.length
    ? await LessonVocabularyModel.find({ lesson_id: { $in: completedLessonIds } }).lean()
    : [];
  const newVocabIds = [...new Set(completedVocabLinks.map((link) => link.vocabulary_id.toString()))].filter(
    (id) => !reviewByVocab.has(id)
  );

  const counts = { due: dueCount, new: newVocabIds.length, boxes };

  let cards: FlashcardCard[] = [];

  if (source === 'due') {
    cards = await buildDueSessionCards(allReviews, newVocabIds, now);
  } else if (source === 'favorites') {
    cards = await buildFavoritesCards(userObjectId, reviewByVocab);
  } else {
    if (!lessonId) {
      throw ApiError.badRequest('Thiếu lessonId cho nguồn "lesson".');
    }
    cards = await buildLessonCards(lessonId, reviewByVocab);
  }

  return { source, cards, counts };
}

async function buildDueSessionCards(
  allReviews: IVocabularyReview[],
  newVocabIds: string[],
  now: Date
): Promise<FlashcardCard[]> {
  // Uu tien the den han, cu nhat truoc (GR-4)
  const dueReviews = allReviews
    .filter((r) => r.next_review_at <= now)
    .sort((a, b) => a.next_review_at.getTime() - b.next_review_at.getTime())
    .slice(0, SESSION_CARD_CAP);

  const dueVocabs = dueReviews.length
    ? await VocabularyModel.find({ _id: { $in: dueReviews.map((r) => r.vocabulary_id) } }).lean()
    : [];
  const dueVocabMap = new Map(dueVocabs.map((v) => [v._id.toString(), v]));

  // Bo qua record mo coi (tu vung da bi admin xoa) - edge case
  const dueCards = dueReviews
    .map((review) => {
      const vocab = dueVocabMap.get(review.vocabulary_id.toString());
      return vocab ? toCard(vocab, review) : null;
    })
    .filter((card): card is FlashcardCard => card !== null);

  const remainingSlots = SESSION_CARD_CAP - dueCards.length;
  const newSlots = Math.max(0, Math.min(remainingSlots, NEW_CARD_CAP));
  const backfillIds = newVocabIds.slice(0, newSlots).map((id) => toObjectId(id));
  const backfillVocabs = backfillIds.length ? await VocabularyModel.find({ _id: { $in: backfillIds } }).lean() : [];
  const newCards = backfillVocabs.map((v) => toCard(v));

  return [...dueCards, ...newCards];
}

async function buildFavoritesCards(
  userObjectId: Types.ObjectId,
  reviewByVocab: Map<string, IVocabularyReview>
): Promise<FlashcardCard[]> {
  const favorites = await UserFavoriteVocabularyModel.find({ user_id: userObjectId }).lean();
  const vocabs = favorites.length
    ? await VocabularyModel.find({ _id: { $in: favorites.map((f) => f.vocabulary_id) } }).lean()
    : [];
  return vocabs.map((v) => toCard(v, reviewByVocab.get(v._id.toString())));
}

async function buildLessonCards(
  lessonId: string,
  reviewByVocab: Map<string, IVocabularyReview>
): Promise<FlashcardCard[]> {
  const lessonObjectId = toObjectId(lessonId, 'lessonId');
  const links = await LessonVocabularyModel.find({ lesson_id: lessonObjectId }).lean();
  const vocabs = links.length
    ? await VocabularyModel.find({ _id: { $in: links.map((l) => l.vocabulary_id) } }).lean()
    : [];
  return vocabs.map((v) => toCard(v, reviewByVocab.get(v._id.toString())));
}

export interface FlashcardReviewInput {
  vocabulary_id: string;
  result: FlashcardResult;
}

export interface FlashcardReviewUpdate {
  vocabulary_id: string;
  box: number;
  next_review_at: Date;
}

// POST /api/flashcards/review - §7. Ap GR-2/GR-3 tuan tu, dedupe theo vocabulary_id (undo, GR-7), cong XP (GR-6)
export async function submitReviews(userId: string, reviews: FlashcardReviewInput[]) {
  const userObjectId = toObjectId(userId, 'userId');
  const now = new Date();

  // GR-7: trong 1 lo co 2 review cung vocabulary_id -> cai sau ghi de (phuc vu undo)
  const dedupedMap = new Map<string, FlashcardResult>();
  for (const review of reviews) {
    dedupedMap.set(review.vocabulary_id, review.result);
  }

  const vocabularyIdMap = new Map([...dedupedMap.keys()].map((id) => [id, toObjectId(id, 'vocabulary_id')]));
  const vocabularyObjectIds = [...vocabularyIdMap.values()];

  // Chi chap nhan review cho tu vung thuc su ton tai - chan farm XP/tao rac record bang vocabulary_id gia
  const existingVocabIds = new Set(
    (await VocabularyModel.find({ _id: { $in: vocabularyObjectIds } }).select('_id').lean()).map((v) =>
      v._id.toString()
    )
  );

  const existingReviews = await VocabularyReviewModel.find({
    user_id: userObjectId,
    vocabulary_id: { $in: vocabularyObjectIds },
  }).lean();
  const existingByVocab = new Map(existingReviews.map((r) => [r.vocabulary_id.toString(), r]));

  const updated: FlashcardReviewUpdate[] = [];

  for (const [vocabularyId, result] of dedupedMap) {
    if (!existingVocabIds.has(vocabularyId)) {
      continue;
    }

    const existing = existingByVocab.get(vocabularyId);
    const { box, nextReviewAt } = applyLeitnerReview(existing?.box, result, now);
    const vocabularyObjectId = vocabularyIdMap.get(vocabularyId)!;

    await VocabularyReviewModel.findOneAndUpdate(
      { user_id: userObjectId, vocabulary_id: vocabularyObjectId },
      {
        $set: { box, next_review_at: nextReviewAt, last_result: result, updated_at: now },
        $inc: { review_count: 1 },
        $setOnInsert: { user_id: userObjectId, vocabulary_id: vocabularyObjectId },
      },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );

    updated.push({ vocabulary_id: vocabularyId, box, next_review_at: nextReviewAt });
  }

  // XP tinh theo so the THUC SU duoc ghi nhan (updated.length), khong tinh vocabulary_id gia
  const xp = await awardFlashcardXp(userObjectId, updated.length, now);

  return { updated, earned_xp: xp.earned, daily_xp_remaining: xp.remaining };
}

function todayDateKey(date: Date): string {
  return date.toISOString().slice(0, 10); // yyyy-mm-dd (UTC)
}

// GR-6: +5 XP phien >= 10 the, +2 XP phien < 10 the; toi da 20 XP/ngay tu flashcard (chong farm XP)
//
// Dung $inc nguyen tu (khong doc-roi-tinh-roi-ghi) de tranh TOCTOU khi nhieu request cung ngay chay dong thoi:
// MongoDB dam bao thu tu toan phan cac ghi tren cung 1 document, nen "oldXp = gia tri sau khi cong - proposedXp"
// luon dung cho DUNG request nay bat ke request khac xen vao luc nao. Neu cong vuot cap, hoan lai phan thua
// bang 1 $inc am de tong luu trong DB khong vuot DAILY_XP_CAP.
async function awardFlashcardXp(
  userObjectId: Types.ObjectId,
  cardsReviewed: number,
  now: Date
): Promise<{ earned: number; remaining: number }> {
  const dateKey = todayDateKey(now);

  if (cardsReviewed <= 0) {
    const dailyRecord = await FlashcardDailyXpModel.findOne({ user_id: userObjectId, date: dateKey }).lean();
    const usedToday = Math.min(DAILY_XP_CAP, dailyRecord?.xp ?? 0);
    return { earned: 0, remaining: Math.max(0, DAILY_XP_CAP - usedToday) };
  }

  const proposedXp = cardsReviewed >= XP_HIGH_THRESHOLD_CARDS ? XP_HIGH_REWARD : XP_LOW_REWARD;

  const incremented = await FlashcardDailyXpModel.findOneAndUpdate(
    { user_id: userObjectId, date: dateKey },
    { $inc: { xp: proposedXp }, $setOnInsert: { user_id: userObjectId, date: dateKey } },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );

  const oldXp = incremented.xp - proposedXp;
  const earned = Math.max(0, Math.min(proposedXp, DAILY_XP_CAP - oldXp));
  const wasted = proposedXp - earned;

  if (wasted > 0) {
    await FlashcardDailyXpModel.updateOne({ user_id: userObjectId, date: dateKey }, { $inc: { xp: -wasted } });
  }

  if (earned > 0) {
    await awardXpAndCollectAchievements(userObjectId, earned);
  }

  return { earned, remaining: Math.max(0, DAILY_XP_CAP - oldXp - earned) };
}
