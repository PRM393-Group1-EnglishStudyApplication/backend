import { Schema, model, type Types } from 'mongoose';

// FR-12 (Offline Mode / idempotency): moi lan nop bai offline duoc client gan mot
// client_submission_id (UUID). Ban ghi nay giu cho id do va cache ket qua cham lan
// dau, de khi sync bi timeout roi retry thi server tra lai ket qua cu thay vi cong
// XP/progress hai lan.
export interface IProcessedSubmission {
  user_id: Types.ObjectId;
  client_submission_id: string;
  lesson_id: Types.ObjectId;
  result?: unknown;
  created_at: Date;
  processed_at?: Date;
}

const processedSubmissionSchema = new Schema<IProcessedSubmission>(
  {
    user_id: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    client_submission_id: { type: String, required: true },
    lesson_id: { type: Schema.Types.ObjectId, ref: 'Lesson', required: true },
    // Snapshot ket qua submitLesson lan dau (SubmitLessonResult) de replay idempotent.
    result: { type: Schema.Types.Mixed },
    created_at: { type: Date, default: Date.now },
    processed_at: { type: Date },
  },
  { versionKey: false }
);

// Chong double-submit: mot (user, client_submission_id) chi ton tai duy nhat.
processedSubmissionSchema.index({ user_id: 1, client_submission_id: 1 }, { unique: true });

export const ProcessedSubmissionModel = model<IProcessedSubmission>(
  'ProcessedSubmission',
  processedSubmissionSchema,
  'processed_submissions'
);
