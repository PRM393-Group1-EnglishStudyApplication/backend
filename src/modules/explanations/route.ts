import { Router } from 'express';
import { requireAuth } from '../../middlewares/auth.middleware.js';
import { validate } from '../../middlewares/validate.middleware.js';
import { explainExercise, explainSchema } from './controller.js';

// Mount tai '/exercises' song song voi exercisesRouter (giong pattern lessonExercisesRouter)
// de khop path POST /api/exercises/:exerciseId/explain ma khong dung cham router exercises hien co.
export const explanationsRouter = Router();

explanationsRouter.post('/:exerciseId/explain', requireAuth, validate(explainSchema), explainExercise);
