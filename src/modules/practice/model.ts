import { Schema, model, type Types } from 'mongoose';

export interface IPracticeAttempt {
  user_id: Types.ObjectId;
  total_questions: number;
  correct_answers: number;
  score: number;
  earned_xp: number;
  created_at: Date;
}

const practiceAttemptSchema = new Schema<IPracticeAttempt>(
  {
    user_id: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    total_questions: { type: Number, required: true },
    correct_answers: { type: Number, required: true },
    score: { type: Number, required: true },
    earned_xp: { type: Number, required: true },
    created_at: { type: Date, required: true, default: Date.now },
  },
  { versionKey: false }
);

practiceAttemptSchema.index({ user_id: 1, created_at: -1 });

export const PracticeAttemptModel = model<IPracticeAttempt>('PracticeAttempt', practiceAttemptSchema, 'practice_attempts');
