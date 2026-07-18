import { normalizeAnswer } from '../../utils/mongo.js';
import { IParsedRow } from './import.parser.js';

export interface ImportIssue {
  row: number;
  field: string;
  message: string;
}

export interface ValidationResult {
  errors: ImportIssue[];
  warnings: ImportIssue[];
  validRows: IParsedRow[];
}

export function validateRows(
  rows: IParsedRow[],
  existingNormalizedQuestions: Set<string>
): ValidationResult {
  const errors: ImportIssue[] = [];
  const warnings: ImportIssue[] = [];
  const validRows: IParsedRow[] = [];

  const seenQuestions = new Map<string, number>();

  for (const row of rows) {
    const rowErrors: ImportIssue[] = [];
    const rowWarnings: ImportIssue[] = [];

    // VR-1: required fields, enum values
    if (!row.question || row.question.trim() === '') {
      rowErrors.push({ row: row.sourceRow, field: 'question', message: 'Câu hỏi không được để trống' });
    }

    const allowedTypes = ['multiple_choice', 'translate', 'listening', 'fill_blank'];
    if (!row.exercise_type || row.exercise_type.trim() === '') {
      rowErrors.push({ row: row.sourceRow, field: 'exercise_type', message: 'Loại câu hỏi không được để trống' });
    } else if (!allowedTypes.includes(row.exercise_type)) {
      rowErrors.push({ row: row.sourceRow, field: 'exercise_type', message: 'Loại câu hỏi không hợp lệ hoặc không được hỗ trợ' });
    }

    const allowedLevels = ['easy', 'medium', 'hard'];
    if (!row.level || row.level.trim() === '') {
      rowErrors.push({ row: row.sourceRow, field: 'level', message: 'Độ khó không được để trống' });
    } else if (!allowedLevels.includes(row.level)) {
      rowErrors.push({ row: row.sourceRow, field: 'level', message: 'Độ khó không hợp lệ (chỉ chấp nhận: easy, medium, hard)' });
    }

    if (!row.correct_answer || row.correct_answer.trim() === '') {
      rowErrors.push({ row: row.sourceRow, field: 'correct_answer', message: 'Đáp án đúng không được để trống' });
    }

    // URL format checks
    const urlRegex = /^https?:\/\/.+/;
    if (row.audio_url && !urlRegex.test(row.audio_url)) {
      rowErrors.push({
        row: row.sourceRow,
        field: 'audio_url',
        message: 'Đường dẫn âm thanh không hợp lệ (phải bắt đầu bằng http:// hoặc https://)',
      });
    }
    if (row.image_url && !urlRegex.test(row.image_url)) {
      rowErrors.push({
        row: row.sourceRow,
        field: 'image_url',
        message: 'Đường dẫn hình ảnh không hợp lệ (phải bắt đầu bằng http:// hoặc https://)',
      });
    }

    const type = row.exercise_type;
    const normalizedCorrect = normalizeAnswer(row.correct_answer);

    // Advanced constraints per type
    if (type === 'multiple_choice') {
      // VR-2: MC needs 2-4 options
      const opts = row.options || [];
      if (opts.length < 2 || opts.length > 4) {
        rowErrors.push({
          row: row.sourceRow,
          field: 'options',
          message: 'Câu hỏi trắc nghiệm phải có từ 2 đến 4 đáp án',
        });
      }

      // VR-3: no duplicate options
      const normalizedOpts = opts.map(o => normalizeAnswer(o.option_text));
      const seenOpts = new Set<string>();
      let hasDup = false;
      for (const opt of normalizedOpts) {
        if (seenOpts.has(opt)) {
          hasDup = true;
          break;
        }
        seenOpts.add(opt);
      }
      if (hasDup) {
        rowErrors.push({
          row: row.sourceRow,
          field: 'options',
          message: 'Các đáp án không được trùng lặp',
        });
      }

      // VR-4: exactly one correct option matching correct_answer
      const correctCount = opts.filter(o => o.is_correct).length;
      if (correctCount === 0) {
        rowErrors.push({
          row: row.sourceRow,
          field: 'correct_answer',
          message: 'Không khớp option nào (multiple_choice)',
        });
      } else if (correctCount > 1) {
        rowErrors.push({
          row: row.sourceRow,
          field: 'correct_answer',
          message: 'Khớp nhiều hơn một option (multiple_choice)',
        });
      }

      // If exactly one option is marked as correct, check that its text matches the correct_answer
      if (correctCount === 1) {
        const correctOpt = opts.find(o => o.is_correct);
        if (correctOpt && normalizeAnswer(correctOpt.option_text) !== normalizedCorrect) {
          rowErrors.push({
            row: row.sourceRow,
            field: 'correct_answer',
            message: 'Đáp án đúng không khớp với đáp án được đánh dấu là đúng',
          });
        }
      }
    } else {
      // VR-5: non-MCQ constraints
      const opts = row.options || [];
      if (opts.length > 0) {
        rowErrors.push({
          row: row.sourceRow,
          field: 'options',
          message: 'Loại câu hỏi này không được có đáp án lựa chọn',
        });
      }

      if (type === 'listening') {
        if (!row.audio_url || row.audio_url.trim() === '') {
          rowErrors.push({
            row: row.sourceRow,
            field: 'audio_url',
            message: 'Câu hỏi nghe yêu cầu đường dẫn âm thanh',
          });
        }
      } else {
        // translate, fill_blank
        if (row.audio_url && row.audio_url.trim() !== '') {
          rowErrors.push({
            row: row.sourceRow,
            field: 'audio_url',
            message: 'Loại câu hỏi này không được có đường dẫn âm thanh',
          });
        }
      }
    }

    // VR-6: Duplicate checks
    if (row.question && row.question.trim() !== '') {
      const normalizedQuestion = normalizeAnswer(row.question);
      if (seenQuestions.has(normalizedQuestion)) {
        const prevRow = seenQuestions.get(normalizedQuestion);
        rowErrors.push({
          row: row.sourceRow,
          field: 'question',
          message: `Câu hỏi bị trùng lặp với dòng ${prevRow} trong file`,
        });
      } else {
        seenQuestions.set(normalizedQuestion, row.sourceRow);
      }

      if (existingNormalizedQuestions.has(normalizedQuestion)) {
        rowWarnings.push({
          row: row.sourceRow,
          field: 'question',
          message: 'Câu hỏi đã tồn tại trong bài học',
        });
      }
    }

    if (rowErrors.length > 0) {
      errors.push(...rowErrors);
    } else {
      validRows.push(row);
    }
    warnings.push(...rowWarnings);
  }

  return { errors, warnings, validRows };
}
