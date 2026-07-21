import { Router } from 'express';
import { requireAuth } from '../../middlewares/auth.middleware.js';
import { validate } from '../../middlewares/validate.middleware.js';
import {
  getPracticePack,
  getWrongAnswers,
  submitPracticeAnswers,
  submitPracticeSchema,
  submitWrongAnswerReviewSchema,
  submitWrongAnswers,
  wrongAnswersQuerySchema,
} from './controller.js';

export const practiceRouter = Router();

practiceRouter.get('/pack', requireAuth, getPracticePack);
practiceRouter.post('/submit', requireAuth, validate(submitPracticeSchema), submitPracticeAnswers);
practiceRouter.get(
  '/wrong-answers',
  requireAuth,
  validate(wrongAnswersQuerySchema, 'query'),
  getWrongAnswers
);
practiceRouter.post(
  '/wrong-answers/submit',
  requireAuth,
  validate(submitWrongAnswerReviewSchema),
  submitWrongAnswers
);
