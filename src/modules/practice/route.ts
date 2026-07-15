import { Router } from 'express';
import { requireAuth } from '../../middlewares/auth.middleware.js';
import { validate } from '../../middlewares/validate.middleware.js';
import { getPracticePack, submitPracticeAnswers, submitPracticeSchema } from './controller.js';

export const practiceRouter = Router();

practiceRouter.get('/pack', requireAuth, getPracticePack);
practiceRouter.post('/submit', requireAuth, validate(submitPracticeSchema), submitPracticeAnswers);
