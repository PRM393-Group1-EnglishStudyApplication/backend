import { z } from 'zod';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { sendSuccess } from '../../utils/ApiResponse.js';
import { flashcardResults } from './model.js';
import { flashcardSources, getSession, submitReviews } from './service.js';

export const sessionQuerySchema = z.object({
  source: z.enum(flashcardSources),
  lessonId: z.string().optional(),
});

type SessionQuery = z.infer<typeof sessionQuerySchema>;

export const reviewBatchSchema = z.object({
  reviews: z
    .array(
      z.object({
        vocabulary_id: z.string().min(1),
        result: z.enum(flashcardResults),
      })
    )
    .min(1, 'reviews khong duoc de trong')
    .max(50, 'toi da 50 review moi lo'),
});

type ReviewBatchBody = z.infer<typeof reviewBatchSchema>;

// GET /api/flashcards/session?source=due|favorites|lesson&lessonId=
export const getFlashcardSession = asyncHandler(async (req, res) => {
  const { source, lessonId } = req.query as unknown as SessionQuery;
  const result = await getSession(req.user!._id.toString(), source, lessonId);
  return sendSuccess(res, result);
});

// POST /api/flashcards/review
export const postFlashcardReview = asyncHandler(async (req, res) => {
  const { reviews } = req.body as ReviewBatchBody;
  const result = await submitReviews(req.user!._id.toString(), reviews);
  return sendSuccess(res, result, `Đã lưu ${result.updated.length} lượt ôn`);
});
