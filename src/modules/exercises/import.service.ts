import mongoose from 'mongoose';
import { ApiError } from '../../utils/ApiError.js';
import { toObjectId, normalizeAnswer } from '../../utils/mongo.js';
import { LessonModel } from '../lessons/model.js';
import { ExerciseModel, ExerciseOptionModel } from './model.js';
import { parseExercises } from './import.parser.js';
import { validateRows } from './import.validator.js';
import path from 'node:path';

export interface ImportReport {
  dryRun: boolean;
  totalRows: number;
  validRows: number;
  inserted: number;
  errors: any[];
  warnings: any[];
  preview: any[];
}

export async function importExercises(
  lessonId: string,
  file: Express.Multer.File,
  options: { dryRun: boolean }
): Promise<ImportReport> {
  const lessonObjId = toObjectId(lessonId, 'lessonId');
  const lesson = await LessonModel.findById(lessonObjId).lean();
  if (!lesson) {
    throw ApiError.notFound('Lesson khong ton tai.');
  }

  // VR-8: File extension/mimetype check
  const ext = path.extname(file.originalname).toLowerCase();
  const allowedExts = ['.csv', '.json'];
  const allowedMimes = ['text/csv', 'application/json', 'application/vnd.ms-excel'];
  if (!allowedExts.includes(ext) || !allowedMimes.includes(file.mimetype)) {
    throw ApiError.badRequest('Dinh dang file khong ho tro. Chi chap nhan file .csv hoac .json');
  }

  // Parse the file
  const parseResult = parseExercises(file.buffer, file.mimetype, file.originalname);
  const { rows, warnings: parserWarnings } = parseResult;

  // Fetch existing exercises to build existing questions list
  const existingExercises = await ExerciseModel.find({ lesson_id: lessonObjId }).lean();
  const existingNormalizedQuestions = new Set(
    existingExercises.map((e) => normalizeAnswer(e.question))
  );

  // Validate the rows
  const { errors, warnings: validatorWarnings, validRows } = validateRows(
    rows,
    existingNormalizedQuestions
  );

  const allWarnings = [...parserWarnings, ...validatorWarnings];

  if (errors.length > 0) {
    throw ApiError.badRequest(
      `File co ${errors.length} dong khong hop le, chua co du lieu nao duoc ghi`,
      errors
    );
  }

  let insertedCount = 0;

  if (!options.dryRun) {
    const session = await mongoose.startSession();
    await session.withTransaction(async () => {
      // Find the last exercise order_index for the lesson
      const lastExercise = await ExerciseModel.findOne({ lesson_id: lessonObjId })
        .sort({ order_index: -1 })
        .session(session)
        .lean();
      let currentOrderIndex = lastExercise?.order_index ?? 0;

      const exerciseDocs: any[] = [];
      const optionDocs: any[] = [];

      for (const row of validRows) {
        currentOrderIndex += 1;
        const exerciseId = new mongoose.Types.ObjectId();
        exerciseDocs.push({
          _id: exerciseId,
          lesson_id: lessonObjId,
          question: row.question.trim(),
          exercise_type: row.exercise_type,
          level: row.level,
          correct_answer: row.correct_answer.trim(),
          audio_url: row.audio_url ? row.audio_url.trim() : undefined,
          image_url: row.image_url ? row.image_url.trim() : undefined,
          order_index: currentOrderIndex,
        });

        if (row.exercise_type === 'multiple_choice' && row.options) {
          row.options.forEach((opt, idx) => {
            optionDocs.push({
              exercise_id: exerciseId,
              option_text: opt.option_text.trim(),
              is_correct: opt.is_correct,
              order_index: idx,
            });
          });
        }
      }

      if (exerciseDocs.length > 0) {
        await ExerciseModel.insertMany(exerciseDocs, { session });
      }
      if (optionDocs.length > 0) {
        await ExerciseOptionModel.insertMany(optionDocs, { session });
      }
      insertedCount = exerciseDocs.length;
    });
    await session.endSession();
  }

  return {
    dryRun: options.dryRun,
    totalRows: rows.length,
    validRows: validRows.length,
    inserted: insertedCount,
    errors,
    warnings: allWarnings,
    preview: rows.slice(0, 5),
  };
}

export function buildImportTemplateCsv(): string {
  return [
    'exercise_type,level,question,correct_answer,option_a,option_b,option_c,option_d,audio_url,image_url',
    'multiple_choice,easy,What is the meaning of \'hello\'?,xin chao,xin chao,tam biet,cam on,,https://example.com/hello.mp3,https://example.com/hello.png',
    'translate,medium,Translate: Goodbye,tam biet,,,,,,',
    'fill_blank,easy,I ___ a student,am,,,,,,',
    'listening,hard,Listen and write,the weather is nice today,,,,https://example.com/audio.mp3,',
  ].join('\n');
}
