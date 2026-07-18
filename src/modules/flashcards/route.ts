import { Router } from 'express';
import { requireAuth } from '../../middlewares/auth.middleware.js';
import { validate } from '../../middlewares/validate.middleware.js';
import { getFlashcardSession, postFlashcardReview, reviewBatchSchema, sessionQuerySchema } from './controller.js';

export const flashcardsRouter = Router();

flashcardsRouter.get('/session', requireAuth, validate(sessionQuerySchema, 'query'), getFlashcardSession);
flashcardsRouter.post('/review', requireAuth, validate(reviewBatchSchema), postFlashcardReview);
