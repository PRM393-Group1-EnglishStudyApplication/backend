import { Schema, model, type HydratedDocument, type Types } from 'mongoose';

export interface IMatchPlayer {
  user_id: Types.ObjectId;
  score: number;
  correct_count: number;
  earned_xp: number;
}

export interface IMatchResult {
  players: IMatchPlayer[];
  winner_user_id: Types.ObjectId | null;
  total_questions: number;
  ended_reason: 'completed' | 'opponent_left';
  created_at: Date;
}

export type MatchResultDocument = HydratedDocument<IMatchResult>;

const matchPlayerSchema = new Schema<IMatchPlayer>(
  {
    user_id: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    score: { type: Number, required: true, default: 0 },
    correct_count: { type: Number, required: true, default: 0 },
    earned_xp: { type: Number, required: true, default: 0 },
  },
  { _id: false }
);

const matchResultSchema = new Schema<IMatchResult>(
  {
    players: {
      type: [matchPlayerSchema],
      required: true,
      validate: {
        validator: (v: IMatchPlayer[]) => v.length === 2,
        message: 'A match result must have exactly two players.',
      },
    },
    winner_user_id: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    total_questions: { type: Number, required: true, default: 10 },
    ended_reason: { type: String, enum: ['completed', 'opponent_left'], required: true },
    created_at: { type: Date, required: true, default: Date.now },
  },
  { versionKey: false }
);

export const MatchResultModel = model<IMatchResult>('MatchResult', matchResultSchema, 'match_results');
