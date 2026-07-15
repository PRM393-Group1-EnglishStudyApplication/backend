import { z } from 'zod';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { sendSuccess } from '../../utils/ApiResponse.js';
import { generatePracticePack, submitPractice } from './service.js';

export const submitPracticeSchema = z.object({
  answers: z.array(
    z.object({
      exerciseId: z.string().min(1),
      userAnswer: z.string().optional(),
    })
  ).length(10),
});

export const getPracticePack = asyncHandler(async (_req, res) => {
  const pack = await generatePracticePack();
  return sendSuccess(res, pack);
});

export const submitPracticeAnswers = asyncHandler(async (req, res) => {
  const payload = submitPracticeSchema.parse(req.body);
  const result = await submitPractice(req.user!, payload.answers);
  return sendSuccess(res, result);
});
