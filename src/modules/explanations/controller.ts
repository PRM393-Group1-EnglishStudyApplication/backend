import { z } from 'zod';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { sendSuccess } from '../../utils/ApiResponse.js';
import { explainWrongAnswer } from './service.js';

export const explainSchema = z.object({
  user_answer: z.string().trim().min(1, 'user_answer khong duoc de trong').max(500),
});

type ExplainBody = z.infer<typeof explainSchema>;

// POST /api/exercises/:exerciseId/explain - giai thich vi sao dap an cua user sai (FR-1..FR-5)
export const explainExercise = asyncHandler(async (req, res) => {
  const { user_answer } = req.body as ExplainBody;
  const result = await explainWrongAnswer(req.params.exerciseId, user_answer, req.user!._id.toString());
  return sendSuccess(res, result);
});
