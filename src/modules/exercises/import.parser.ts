import { parse } from 'csv-parse/sync';
import { normalizeAnswer } from '../../utils/mongo.js';
import { ApiError } from '../../utils/ApiError.js';

export interface IParsedOption {
  option_text: string;
  is_correct: boolean;
}

export interface IParsedRow {
  sourceRow: number;
  question: string;
  exercise_type: string;
  level: string;
  correct_answer: string;
  options: IParsedOption[];
  audio_url?: string;
  image_url?: string;
}

export interface ParseResult {
  rows: IParsedRow[];
  warnings: { row: number | null; field: string | null; message: string }[];
}

export function parseExercises(
  buffer: Buffer,
  mimetype: string,
  fileName: string
): ParseResult {
  const ext = fileName.split('.').pop()?.toLowerCase();

  if (ext === 'json' || mimetype === 'application/json') {
    return parseJson(buffer);
  } else if (ext === 'csv' || mimetype === 'text/csv' || mimetype === 'application/vnd.ms-excel') {
    return parseCsv(buffer);
  } else {
    throw ApiError.badRequest('Định dạng file không hỗ trợ. Chỉ chấp nhận file .csv hoặc .json');
  }
}

function parseJson(buffer: Buffer): ParseResult {
  let data: any;
  try {
    data = JSON.parse(buffer.toString('utf-8'));
  } catch (err: any) {
    throw ApiError.badRequest('Định dạng JSON không hợp lệ');
  }

  if (!Array.isArray(data)) {
    throw ApiError.badRequest('JSON phải là mảng câu hỏi');
  }

  if (data.length === 0) {
    throw ApiError.badRequest('File không có câu hỏi nào');
  }
  if (data.length > 100) {
    throw ApiError.badRequest('File vượt quá giới hạn 100 câu hỏi');
  }

  const rows: IParsedRow[] = [];
  data.forEach((item, index) => {
    const sourceRow = index + 1;
    const optionsRaw = item.options;
    const options: IParsedOption[] = [];

    if (Array.isArray(optionsRaw)) {
      optionsRaw.forEach((opt: any) => {
        if (opt && typeof opt === 'object') {
          const text = String(opt.option_text ?? '').trim();
          if (text !== '') {
            options.push({
              option_text: text,
              is_correct: !!opt.is_correct,
            });
          }
        }
      });
    }

    rows.push({
      sourceRow,
      question: String(item.question ?? '').trim(),
      exercise_type: String(item.exercise_type ?? '').trim(),
      level: String(item.level ?? '').trim(),
      correct_answer: String(item.correct_answer ?? '').trim(),
      options,
      audio_url: item.audio_url ? String(item.audio_url).trim() : undefined,
      image_url: item.image_url ? String(item.image_url).trim() : undefined,
    });
  });

  return { rows, warnings: [] };
}

function parseCsv(buffer: Buffer): ParseResult {
  const csvContent = buffer.toString('utf-8');
  if (!csvContent.trim()) {
    throw ApiError.badRequest('File không có câu hỏi nào');
  }

  let records: any[];
  try {
    records = parse(csvContent, {
      columns: (headers: string[]) => headers.map(h => h.trim().toLowerCase()),
      bom: true,
      trim: true,
      skip_empty_lines: true,
    });
  } catch (err: any) {
    throw ApiError.badRequest('Định dạng CSV không hợp lệ: ' + err.message);
  }

  if (records.length === 0) {
    throw ApiError.badRequest('File không có câu hỏi nào');
  }
  if (records.length > 100) {
    throw ApiError.badRequest('File vượt quá giới hạn 100 câu hỏi');
  }

  const warnings: ParseResult['warnings'] = [];
  const firstRecord = records[0];
  const headers = Object.keys(firstRecord);

  const knownHeaders = new Set([
    'exercise_type',
    'level',
    'question',
    'correct_answer',
    'audio_url',
    'image_url',
  ]);

  const unknownHeaders = headers.filter(
    h => !knownHeaders.has(h) && !h.startsWith('option_')
  );

  if (unknownHeaders.length > 0) {
    warnings.push({
      row: 1,
      field: 'header',
      message: `Cột không xác định: ${unknownHeaders.join(', ')}`,
    });
  }

  const rows: IParsedRow[] = [];
  records.forEach((rec, index) => {
    const sourceRow = index + 2;

    const question = String(rec.question ?? '').trim();
    const exerciseType = String(rec.exercise_type ?? '').trim();
    const level = String(rec.level ?? '').trim();
    const correctAnswer = String(rec.correct_answer ?? '').trim();
    const audioUrl = rec.audio_url ? String(rec.audio_url).trim() : undefined;
    const imageUrl = rec.image_url ? String(rec.image_url).trim() : undefined;

    const options: IParsedOption[] = [];
    headers.forEach(h => {
      if (h.startsWith('option_')) {
        const text = String(rec[h] ?? '').trim();
        if (text !== '') {
          options.push({
            option_text: text,
            is_correct: normalizeAnswer(text) === normalizeAnswer(correctAnswer),
          });
        }
      }
    });

    rows.push({
      sourceRow,
      question,
      exercise_type: exerciseType,
      level,
      correct_answer: correctAnswer,
      options,
      audio_url: audioUrl || undefined,
      image_url: imageUrl || undefined,
    });
  });

  return { rows, warnings };
}
