import type { Request, Response } from 'express';
import multer from 'multer';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { sendSuccess } from '../../utils/ApiResponse.js';
import { ApiError } from '../../utils/ApiError.js';
import { logger } from '../../config/logger.js';
import { importExercises, buildImportTemplateCsv } from './import.service.js';

const MAX_IMPORT_SIZE = 1 * 1024 * 1024; // 1MB

export const importUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_IMPORT_SIZE },
});

export const postImportExercises = asyncHandler(async (req: Request, res: Response) => {
  const { lessonId } = req.params;
  const dryRun = req.query.dryRun === 'true';

  if (!req.file) {
    throw ApiError.badRequest('Thieu file import. Gui multipart/form-data voi field "file".');
  }

  const report = await importExercises(lessonId, req.file, { dryRun });

  if (!dryRun && req.user) {
    logger.info(`Admin ${req.user.email} imported ${report.inserted} exercises into lesson ${lessonId}`);
  }

  const message = dryRun
    ? 'Kiem tra file hoan tat, khong co loi.'
    : `Da import thanh cong ${report.inserted} cau hoi.`;

  return sendSuccess(res, report, message, dryRun ? 200 : 201);
});

export const getImportTemplate = asyncHandler(async (_req: Request, res: Response) => {
  const csv = buildImportTemplateCsv();
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="exercise_import_template.csv"');
  res.status(200).send(csv);
});
