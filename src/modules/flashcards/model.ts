import { Schema, model, type Types } from 'mongoose';

export const flashcardResults = ['known', 'unknown'] as const;
export type FlashcardResult = (typeof flashcardResults)[number];

// Trang thai on tap Leitner cua 1 cap (user, vocabulary). Khong co record = the moi, chua tung on (GR-1)
export interface IVocabularyReview {
  user_id: Types.ObjectId;
  vocabulary_id: Types.ObjectId;
  box: number; // 1-5
  next_review_at: Date;
  last_result: FlashcardResult;
  review_count: number;
  updated_at: Date;
}

const vocabularyReviewSchema = new Schema<IVocabularyReview>(
  {
    user_id: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    vocabulary_id: { type: Schema.Types.ObjectId, ref: 'Vocabulary', required: true },
    box: { type: Number, required: true, min: 1, max: 5 },
    next_review_at: { type: Date, required: true },
    last_result: { type: String, enum: flashcardResults, required: true },
    review_count: { type: Number, default: 0 },
    updated_at: { type: Date, default: () => new Date() },
  },
  { versionKey: false }
);

vocabularyReviewSchema.index({ user_id: 1, vocabulary_id: 1 }, { unique: true });
// Query "den han" - GR-4
vocabularyReviewSchema.index({ user_id: 1, next_review_at: 1 });

export const VocabularyReviewModel = model<IVocabularyReview>(
  'VocabularyReview',
  vocabularyReviewSchema,
  'vocabulary_reviews'
);

// Theo doi XP/ngay tu flashcard de ap cap 20 XP/ngay (GR-6, chong farm XP)
export interface IFlashcardDailyXp {
  user_id: Types.ObjectId;
  date: string; // yyyy-mm-dd (UTC)
  xp: number;
}

const flashcardDailyXpSchema = new Schema<IFlashcardDailyXp>(
  {
    user_id: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    date: { type: String, required: true },
    xp: { type: Number, default: 0 },
  },
  { versionKey: false }
);

flashcardDailyXpSchema.index({ user_id: 1, date: 1 }, { unique: true });

export const FlashcardDailyXpModel = model<IFlashcardDailyXp>(
  'FlashcardDailyXp',
  flashcardDailyXpSchema,
  'flashcard_daily_xp'
);
