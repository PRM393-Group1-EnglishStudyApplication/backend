import { after, afterEach, before, beforeEach, describe, it, type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import mongoose, { Types } from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { env } from '../../config/env.js';
import { ApiError } from '../../utils/ApiError.js';
import { ExerciseModel, ExerciseOptionModel, type ExerciseLevel, type ExerciseType } from '../exercises/model.js';
import { ExerciseExplanationModel } from './model.js';
import { explanationRateLimiter } from './rateLimiter.js';
import { clearExplanationCache, explainWrongAnswer } from './service.js';

let memoryServer: MongoMemoryServer;
const userId = new Types.ObjectId().toString();

function setKimiApiKey(value: string): void {
  (env.kimi as { apiKey: string }).apiKey = value;
}

function mockKimiSuccess(t: TestContext, content: string) {
  return t.mock.method(
    globalThis,
    'fetch',
    async () => new Response(JSON.stringify({ choices: [{ message: { content } }] }), { status: 200 })
  );
}

async function seedExercise(
  overrides: Partial<{ exercise_type: ExerciseType; correct_answer: string; level: ExerciseLevel }> = {}
) {
  const exercise = await ExerciseModel.create({
    lesson_id: new Types.ObjectId(),
    question: 'Yesterday I ___ to school.',
    exercise_type: overrides.exercise_type ?? 'multiple_choice',
    level: overrides.level ?? 'easy',
    correct_answer: overrides.correct_answer ?? 'went',
  });
  await ExerciseOptionModel.create([
    { exercise_id: exercise._id, option_text: 'went', is_correct: true },
    { exercise_id: exercise._id, option_text: 'goed', is_correct: false },
  ]);
  return exercise;
}

before(async () => {
  memoryServer = await MongoMemoryServer.create();
  await mongoose.connect(memoryServer.getUri());
  // Cho unique index { exercise_id, user_answer_normalized } build xong truoc khi test race condition
  await ExerciseExplanationModel.init();
});

after(async () => {
  await mongoose.disconnect();
  await memoryServer.stop();
});

beforeEach(async () => {
  await ExerciseModel.deleteMany({});
  await ExerciseOptionModel.deleteMany({});
  await ExerciseExplanationModel.deleteMany({});
  explanationRateLimiter.reset();
});

afterEach(() => {
  setKimiApiKey('');
});

describe('explanations.explainWrongAnswer - validation', () => {
  it('nem 404 khi exercise khong ton tai', async () => {
    const missingId = new Types.ObjectId().toString();
    await assert.rejects(
      () => explainWrongAnswer(missingId, 'goed', userId),
      (err) => err instanceof ApiError && err.statusCode === 404
    );
  });

  it('nem 400 khi exerciseId sai dinh dang', async () => {
    await assert.rejects(
      () => explainWrongAnswer('not-an-objectid', 'goed', userId),
      (err) => err instanceof ApiError && err.statusCode === 400
    );
  });

  it('nem 400 khi user_answer trung correct_answer (khong phan biet hoa/thuong, khoang trang)', async () => {
    const exercise = await seedExercise();
    await assert.rejects(
      () => explainWrongAnswer(exercise._id.toString(), '  WENT ', userId),
      (err) => err instanceof ApiError && err.statusCode === 400
    );
  });

  it('nem 400 khi user_answer trung mot option dung khac voi correct_answer field', async () => {
    const exercise = await ExerciseModel.create({
      lesson_id: new Types.ObjectId(),
      question: 'Choose the correct word',
      exercise_type: 'multiple_choice',
      level: 'easy',
      correct_answer: 'went',
    });
    await ExerciseOptionModel.create({ exercise_id: exercise._id, option_text: 'go (past)', is_correct: true });

    await assert.rejects(
      () => explainWrongAnswer(exercise._id.toString(), 'go (past)', userId),
      (err) => err instanceof ApiError && err.statusCode === 400
    );
  });
});

describe('explanations.explainWrongAnswer - cache', () => {
  it('cache hit tra ve ngay, khong goi LLM', async (t) => {
    const exercise = await seedExercise();
    await ExerciseExplanationModel.create({
      exercise_id: exercise._id,
      user_answer_normalized: 'goed',
      explanation: { why_wrong: 'a', why_correct: 'b', tip: 'c' },
      model: 'moonshot-v1-8k',
    });
    const fetchMock = t.mock.method(globalThis, 'fetch', async () => {
      throw new Error('khong duoc goi LLM khi cache hit');
    });

    const result = await explainWrongAnswer(exercise._id.toString(), 'GOED', userId);

    assert.equal(result.cached, true);
    assert.deepEqual(result.explanation, { why_wrong: 'a', why_correct: 'b', tip: 'c' });
    assert.equal(fetchMock.mock.callCount(), 0);
  });

  it('dap an sai khac nhau la khoa cache khac nhau', async (t) => {
    const exercise = await seedExercise();
    await ExerciseExplanationModel.create({
      exercise_id: exercise._id,
      user_answer_normalized: 'goed',
      explanation: { why_wrong: 'a', why_correct: 'b', tip: 'c' },
      model: 'moonshot-v1-8k',
    });
    setKimiApiKey('test-key');
    mockKimiSuccess(t, JSON.stringify({ why_wrong: 'x', why_correct: 'y', tip: 'z' }));

    const result = await explainWrongAnswer(exercise._id.toString(), 'go2school', userId);

    assert.equal(result.cached, false);
    assert.deepEqual(result.explanation, { why_wrong: 'x', why_correct: 'y', tip: 'z' });
  });
});

describe('explanations.explainWrongAnswer - goi LLM', () => {
  it('nem 503 khi chua cau hinh KIMI_API_KEY', async () => {
    const exercise = await seedExercise();
    setKimiApiKey('');
    await assert.rejects(
      () => explainWrongAnswer(exercise._id.toString(), 'goed', userId),
      (err) => err instanceof ApiError && err.statusCode === 503
    );
  });

  it('nem 429 khi vuot rate limit (khong tinh cache hit)', async () => {
    const exercise = await seedExercise();
    setKimiApiKey('test-key');
    for (let i = 0; i < 30; i += 1) {
      explanationRateLimiter.consume(userId);
    }
    await assert.rejects(
      () => explainWrongAnswer(exercise._id.toString(), 'goed', userId),
      (err) => err instanceof ApiError && err.statusCode === 429
    );
  });

  it('nem 502 khi upstream Kimi tra loi', async (t) => {
    const exercise = await seedExercise();
    setKimiApiKey('test-key');
    t.mock.method(globalThis, 'fetch', async () => new Response('server error', { status: 500 }));

    await assert.rejects(
      () => explainWrongAnswer(exercise._id.toString(), 'goed', userId),
      (err) => err instanceof ApiError && err.statusCode === 502
    );
  });

  it('nem 502 khi Kimi tra ve noi dung rong', async (t) => {
    const exercise = await seedExercise();
    setKimiApiKey('test-key');
    mockKimiSuccess(t, '');

    await assert.rejects(
      () => explainWrongAnswer(exercise._id.toString(), 'goed', userId),
      (err) => err instanceof ApiError && err.statusCode === 502
    );
  });

  it('goi thanh cong: parse JSON (co the boc fence), luu cache, tra cached:false', async (t) => {
    const exercise = await seedExercise();
    setKimiApiKey('test-key');
    mockKimiSuccess(
      t,
      '```json\n{"why_wrong": "Ban dung -ed cho dong tu bat quy tac", "why_correct": "go -> went", "tip": "go/went/gone"}\n```'
    );

    const result = await explainWrongAnswer(exercise._id.toString(), 'goed', userId);

    assert.equal(result.cached, false);
    assert.equal(result.correct_answer, 'went');
    assert.deepEqual(result.explanation, {
      why_wrong: 'Ban dung -ed cho dong tu bat quy tac',
      why_correct: 'go -> went',
      tip: 'go/went/gone',
    });

    const stored = await ExerciseExplanationModel.findOne({
      exercise_id: exercise._id,
      user_answer_normalized: 'goed',
    }).lean();
    assert.ok(stored);
    assert.equal(stored!.model, env.kimi.model);
  });

  it('fallback why_correct = raw text khi LLM tra ve text khong phai JSON', async (t) => {
    const exercise = await seedExercise();
    setKimiApiKey('test-key');
    mockKimiSuccess(t, 'Xin loi toi khong the giai thich luc nay.');

    const result = await explainWrongAnswer(exercise._id.toString(), 'goed', userId);

    assert.deepEqual(result.explanation, {
      why_wrong: '',
      why_correct: 'Xin loi toi khong the giai thich luc nay.',
      tip: '',
    });
  });

  it('2 request dua nhau cung 1 khoa cache -> khong loi, chi luu 1 ban ghi (unique index)', async (t) => {
    const exercise = await seedExercise();
    setKimiApiKey('test-key');
    mockKimiSuccess(t, JSON.stringify({ why_wrong: 'a', why_correct: 'b', tip: 'c' }));

    const [first, second] = await Promise.all([
      explainWrongAnswer(exercise._id.toString(), 'goed', userId),
      explainWrongAnswer(exercise._id.toString(), 'goed', userId),
    ]);

    assert.deepEqual(first.explanation, { why_wrong: 'a', why_correct: 'b', tip: 'c' });
    assert.deepEqual(second.explanation, { why_wrong: 'a', why_correct: 'b', tip: 'c' });

    const count = await ExerciseExplanationModel.countDocuments({
      exercise_id: exercise._id,
      user_answer_normalized: 'goed',
    });
    assert.equal(count, 1);
  });
});

describe('explanations.clearExplanationCache', () => {
  it('xoa toan bo cache cua 1 exercise', async () => {
    const exercise = await seedExercise();
    await ExerciseExplanationModel.create({
      exercise_id: exercise._id,
      user_answer_normalized: 'goed',
      explanation: { why_wrong: 'a', why_correct: 'b', tip: 'c' },
      model: 'moonshot-v1-8k',
    });

    await clearExplanationCache(exercise._id.toString());

    const count = await ExerciseExplanationModel.countDocuments({ exercise_id: exercise._id });
    assert.equal(count, 0);
  });
});
