import { asyncHandler } from '../../utils/asyncHandler.js';
import { sendSuccess } from '../../utils/ApiResponse.js';
import {
  getMyLearnedVocabularyCount,
  getMyLessonProgress,
  getMyProgress,
} from './service.js';

export const getProgressMe = asyncHandler(async (req, res) => {
  return sendSuccess(res, await getMyProgress(req.user!._id.toString()));
});

export const getProgressMeLesson = asyncHandler(async (req, res) => {
  return sendSuccess(res, await getMyLessonProgress(req.user!._id.toString(), req.params.lessonId));
});

export const getLearnedVocabularyCount = asyncHandler(async (req, res) => {
  const count = await getMyLearnedVocabularyCount(req.user!._id.toString());
  return sendSuccess(res, { count });
});
