import { z } from 'zod';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { sendSuccess } from '../../utils/ApiResponse.js';
import {
  generatePracticePack,
  getWrongAnswerPack,
  submitPractice,
  submitWrongAnswerReview,
} from './service.js';

const submittedAnswerSchema = z.object({
  exerciseId: z.string().min(1),
  userAnswer: z.string().optional(),
});

const uniqueAnswers = (
  answers: Array<{ exerciseId: string }>,
  context: z.RefinementCtx
) => {
  if (new Set(answers.map((answer) => answer.exerciseId)).size !== answers.length) {
    context.addIssue({
      code: z.ZodIssueCode.custom,
      message: 'Exercise IDs must be unique.',
    });
  }
};

export const submitPracticeSchema = z.object({
  answers: z.array(submittedAnswerSchema).length(10).superRefine(uniqueAnswers),
});

export const wrongAnswersQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(10).default(10),
});

export const submitWrongAnswerReviewSchema = z.object({
  answers: z.array(submittedAnswerSchema).min(1).max(10).superRefine(uniqueAnswers),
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

export const getWrongAnswers = asyncHandler(async (req, res) => {
  const query = wrongAnswersQuerySchema.parse(req.query);
  return sendSuccess(
    res,
    await getWrongAnswerPack(req.user!._id.toString(), query.limit)
  );
});

export const submitWrongAnswers = asyncHandler(async (req, res) => {
  const payload = submitWrongAnswerReviewSchema.parse(req.body);
  return sendSuccess(res, await submitWrongAnswerReview(req.user!, payload.answers));
});
