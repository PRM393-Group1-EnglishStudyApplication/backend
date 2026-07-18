import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { parseExplanationResponse } from './parse.js';

describe('explanations.parseExplanationResponse', () => {
  it('parse JSON hop le truc tiep', () => {
    const raw = '{"why_wrong": "sai o day", "why_correct": "dung vi the nay", "tip": "meo nho"}';
    assert.deepEqual(parseExplanationResponse(raw), {
      why_wrong: 'sai o day',
      why_correct: 'dung vi the nay',
      tip: 'meo nho',
    });
  });

  it('strip markdown json fence truoc khi parse', () => {
    const raw = '```json\n{"why_wrong": "a", "why_correct": "b", "tip": "c"}\n```';
    assert.deepEqual(parseExplanationResponse(raw), { why_wrong: 'a', why_correct: 'b', tip: 'c' });
  });

  it('strip fence khong co tu khoa json', () => {
    const raw = '```\n{"why_wrong": "a", "why_correct": "b", "tip": "c"}\n```';
    assert.deepEqual(parseExplanationResponse(raw), { why_wrong: 'a', why_correct: 'b', tip: 'c' });
  });

  it('trich block {...} dau tien khi LLM keo them text thua', () => {
    const raw = 'Day la giai thich cua toi:\n{"why_wrong": "a", "why_correct": "b", "tip": "c"}\nCam on ban!';
    assert.deepEqual(parseExplanationResponse(raw), { why_wrong: 'a', why_correct: 'b', tip: 'c' });
  });

  it('bo qua dau ngoac nam trong chuoi khi tim block JSON', () => {
    const raw = '{"why_wrong": "loi o { day }", "why_correct": "dung", "tip": "meo"}';
    assert.deepEqual(parseExplanationResponse(raw), {
      why_wrong: 'loi o { day }',
      why_correct: 'dung',
      tip: 'meo',
    });
  });

  it('fallback dua toan bo text vao why_correct khi khong parse duoc', () => {
    const raw = 'Xin loi, toi khong the giai thich duoc luc nay.';
    assert.deepEqual(parseExplanationResponse(raw), {
      why_wrong: '',
      why_correct: raw,
      tip: '',
    });
  });

  it('dien rong cho truong bi thieu trong JSON hop le', () => {
    const raw = '{"why_wrong": "a", "tip": "c"}';
    assert.deepEqual(parseExplanationResponse(raw), { why_wrong: 'a', why_correct: '', tip: 'c' });
  });

  it('bo qua truong khong phai string', () => {
    const raw = '{"why_wrong": 123, "why_correct": "b", "tip": null}';
    assert.deepEqual(parseExplanationResponse(raw), { why_wrong: '', why_correct: 'b', tip: '' });
  });
});
