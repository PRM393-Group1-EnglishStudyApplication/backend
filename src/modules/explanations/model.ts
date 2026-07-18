import { Schema, model, type Types } from 'mongoose';

export interface IExplanationContent {
  why_wrong: string;
  why_correct: string;
  tip: string;
}

export interface IExerciseExplanation {
  exercise_id: Types.ObjectId;
  user_answer_normalized: string;
  explanation: IExplanationContent;
  model: string;
  created_at?: Date;
}

const explanationContentSchema = new Schema<IExplanationContent>(
  {
    // Khong dat required: true - Mongoose coi chuoi rong la "thieu" doi voi String required,
    // nhung chuoi rong la gia tri hop le khi LLM tra ve text khong parse duoc JSON (fallback FR-4).
    why_wrong: { type: String, default: '' },
    why_correct: { type: String, default: '' },
    tip: { type: String, default: '' },
  },
  { _id: false }
);

const exerciseExplanationSchema = new Schema<IExerciseExplanation>(
  {
    exercise_id: { type: Schema.Types.ObjectId, ref: 'Exercise', required: true },
    user_answer_normalized: { type: String, required: true },
    explanation: { type: explanationContentSchema, required: true },
    model: { type: String, required: true },
    created_at: { type: Date, default: () => new Date() },
  },
  { versionKey: false }
);

// Cache: cung 1 cap (exercise, dap an sai da chuan hoa) chi luu 1 ban ghi
exerciseExplanationSchema.index({ exercise_id: 1, user_answer_normalized: 1 }, { unique: true });

export const ExerciseExplanationModel = model<IExerciseExplanation>(
  'ExerciseExplanation',
  exerciseExplanationSchema,
  'exercise_explanations'
);
