import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { validateRows } from './import.validator.js';
import { IParsedRow } from './import.parser.js';

describe('import.validator.validateRows', () => {
  const existingSet = new Set<string>(['already exist']);

  it('VR-1: should fail if required fields are missing or enums are invalid', () => {
    const rows: IParsedRow[] = [
      {
        sourceRow: 2,
        question: '',
        exercise_type: 'invalid_type',
        level: 'invalid_level',
        correct_answer: '',
        options: [],
      },
    ];

    const result = validateRows(rows, existingSet);
    assert.ok(result.errors.length > 0);

    const types = result.errors.map(e => e.field);
    assert.ok(types.includes('question'));
    assert.ok(types.includes('exercise_type'));
    assert.ok(types.includes('level'));
    assert.ok(types.includes('correct_answer'));
  });

  it('VR-2: should fail MCQ if options count is outside 2-4 range', () => {
    const rows1: IParsedRow[] = [
      {
        sourceRow: 2,
        question: 'MCQ with 1 option',
        exercise_type: 'multiple_choice',
        level: 'easy',
        correct_answer: 'Option A',
        options: [{ option_text: 'Option A', is_correct: true }],
      },
    ];

    const result1 = validateRows(rows1, existingSet);
    assert.equal(result1.errors.length, 1);
    assert.equal(result1.errors[0].field, 'options');
    assert.equal(result1.errors[0].message, 'Câu hỏi trắc nghiệm phải có từ 2 đến 4 đáp án');

    const rows2: IParsedRow[] = [
      {
        sourceRow: 2,
        question: 'MCQ with 5 options',
        exercise_type: 'multiple_choice',
        level: 'easy',
        correct_answer: 'Option A',
        options: [
          { option_text: 'Option A', is_correct: true },
          { option_text: 'Option B', is_correct: false },
          { option_text: 'Option C', is_correct: false },
          { option_text: 'Option D', is_correct: false },
          { option_text: 'Option E', is_correct: false },
        ],
      },
    ];

    const result2 = validateRows(rows2, existingSet);
    assert.equal(result2.errors.length, 1);
    assert.equal(result2.errors[0].field, 'options');
  });

  it('VR-3: should fail MCQ if options contain duplicate text', () => {
    const rows: IParsedRow[] = [
      {
        sourceRow: 2,
        question: 'MCQ with duplicates',
        exercise_type: 'multiple_choice',
        level: 'easy',
        correct_answer: 'Option A',
        options: [
          { option_text: 'Option A', is_correct: true },
          { option_text: 'Option A', is_correct: false },
          { option_text: 'Option B', is_correct: false },
        ],
      },
    ];

    const result = validateRows(rows, existingSet);
    assert.equal(result.errors.length, 1);
    assert.equal(result.errors[0].field, 'options');
    assert.equal(result.errors[0].message, 'Các đáp án không được trùng lặp');
  });

  it('VR-4: should fail MCQ if correct_answer does not match exactly one correct option', () => {
    const rows1: IParsedRow[] = [
      {
        sourceRow: 2,
        question: 'MCQ with no correct option',
        exercise_type: 'multiple_choice',
        level: 'easy',
        correct_answer: 'Option C',
        options: [
          { option_text: 'Option A', is_correct: false },
          { option_text: 'Option B', is_correct: false },
        ],
      },
    ];

    const result1 = validateRows(rows1, existingSet);
    assert.equal(result1.errors.length, 1);
    assert.equal(result1.errors[0].field, 'correct_answer');

    // We can also test correct count using different names
    const rows3: IParsedRow[] = [
      {
        sourceRow: 2,
        question: 'MCQ with multiple marked correct',
        exercise_type: 'multiple_choice',
        level: 'easy',
        correct_answer: 'Option A',
        options: [
          { option_text: 'Option A', is_correct: true },
          { option_text: 'Option B', is_correct: true },
        ],
      },
    ];

    const result3 = validateRows(rows3, existingSet);
    assert.ok(result3.errors.length > 0);
    assert.ok(result3.errors.some(e => e.field === 'correct_answer'));
  });

  it('VR-5: should check non-MCQ restrictions and listening audio_url requirements', () => {
    // translate with options
    const rows1: IParsedRow[] = [
      {
        sourceRow: 2,
        question: 'Translate question',
        exercise_type: 'translate',
        level: 'easy',
        correct_answer: 'answer',
        options: [{ option_text: 'Option A', is_correct: false }],
      },
    ];
    const result1 = validateRows(rows1, existingSet);
    assert.equal(result1.errors.length, 1);
    assert.equal(result1.errors[0].field, 'options');

    // listening without audio_url
    const rows2: IParsedRow[] = [
      {
        sourceRow: 2,
        question: 'Listening question',
        exercise_type: 'listening',
        level: 'easy',
        correct_answer: 'answer',
        options: [],
      },
    ];
    const result2 = validateRows(rows2, existingSet);
    assert.equal(result2.errors.length, 1);
    assert.equal(result2.errors[0].field, 'audio_url');

    // fill_blank with audio_url
    const rows3: IParsedRow[] = [
      {
        sourceRow: 2,
        question: 'Fill blank question',
        exercise_type: 'fill_blank',
        level: 'easy',
        correct_answer: 'answer',
        options: [],
        audio_url: 'https://example.com/audio.mp3',
      },
    ];
    const result3 = validateRows(rows3, existingSet);
    assert.equal(result3.errors.length, 1);
    assert.equal(result3.errors[0].field, 'audio_url');
  });

  it('VR-6: should handle duplicate question warnings and errors', () => {
    // intra-file duplicate
    const rows: IParsedRow[] = [
      {
        sourceRow: 2,
        question: 'Duplicated question',
        exercise_type: 'fill_blank',
        level: 'easy',
        correct_answer: 'answer1',
        options: [],
      },
      {
        sourceRow: 3,
        question: 'Duplicated question',
        exercise_type: 'fill_blank',
        level: 'easy',
        correct_answer: 'answer2',
        options: [],
      },
    ];

    const result = validateRows(rows, existingSet);
    assert.equal(result.errors.length, 1);
    assert.equal(result.errors[0].field, 'question');
    assert.equal(result.errors[0].message, 'Câu hỏi bị trùng lặp với dòng 2 trong file');

    // database duplicate warning
    const rows2: IParsedRow[] = [
      {
        sourceRow: 2,
        question: 'Already Exist',
        exercise_type: 'fill_blank',
        level: 'easy',
        correct_answer: 'answer',
        options: [],
      },
    ];
    const result2 = validateRows(rows2, existingSet);
    assert.equal(result2.errors.length, 0);
    assert.equal(result2.warnings.length, 1);
    assert.equal(result2.warnings[0].field, 'question');
    assert.equal(result2.warnings[0].message, 'Câu hỏi đã tồn tại trong bài học');
  });
});
