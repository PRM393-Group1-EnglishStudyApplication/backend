import { after, before, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import mongoose, { Types } from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { ExerciseExplanationModel } from '../explanations/model.js';
import { ExerciseModel, ExerciseOptionModel } from './model.js';
import {
  createExerciseOption,
  deleteExercise,
  deleteExerciseOption,
  updateExercise,
  updateExerciseOption,
} from './service.js';

let memoryServer: MongoMemoryServer;

before(async () => {
  memoryServer = await MongoMemoryServer.create();
  await mongoose.connect(memoryServer.getUri());
});

after(async () => {
  await mongoose.disconnect();
  await memoryServer.stop();
});

beforeEach(async () => {
  await ExerciseModel.deleteMany({});
  await ExerciseOptionModel.deleteMany({});
  await ExerciseExplanationModel.deleteMany({});
});

async function seedExerciseWithCache() {
  const exercise = await ExerciseModel.create({
    lesson_id: new Types.ObjectId(),
    question: 'Q',
    exercise_type: 'translate',
    level: 'easy',
    correct_answer: 'went',
  });
  const option = await ExerciseOptionModel.create({
    exercise_id: exercise._id,
    option_text: 'went',
    is_correct: true,
  });
  await ExerciseExplanationModel.create({
    exercise_id: exercise._id,
    user_answer_normalized: 'goed',
    explanation: { why_wrong: 'a', why_correct: 'b', tip: 'c' },
    model: 'moonshot-v1-8k',
  });
  return { exercise, option };
}

async function cacheCountFor(exerciseId: Types.ObjectId) {
  return ExerciseExplanationModel.countDocuments({ exercise_id: exerciseId });
}

// Requirement 2, FR-6: sua/xoa exercise hoac option phai xoa cache giai thich AI cu cua exercise do,
// vi correct_answer/options thay doi lam giai thich cu khong con dung.
describe('exercises cache invalidation (Requirement 2 FR-6)', () => {
  it('updateExercise xoa cache giai thich cua exercise do', async () => {
    const { exercise } = await seedExerciseWithCache();
    await updateExercise(exercise._id.toString(), { correct_answer: 'go' });
    assert.equal(await cacheCountFor(exercise._id), 0);
  });

  it('deleteExercise xoa cache giai thich cua exercise do', async () => {
    const { exercise } = await seedExerciseWithCache();
    await deleteExercise(exercise._id.toString());
    assert.equal(await cacheCountFor(exercise._id), 0);
  });

  it('createExerciseOption xoa cache giai thich (them option moi co the doi dap an dung)', async () => {
    const { exercise } = await seedExerciseWithCache();
    await createExerciseOption({ exercise_id: exercise._id, option_text: 'gone', is_correct: false });
    assert.equal(await cacheCountFor(exercise._id), 0);
  });

  it('updateExerciseOption xoa cache giai thich cua exercise so huu option do', async () => {
    const { exercise, option } = await seedExerciseWithCache();
    await updateExerciseOption(option._id.toString(), { is_correct: false });
    assert.equal(await cacheCountFor(exercise._id), 0);
  });

  it('deleteExerciseOption xoa cache giai thich cua exercise so huu option do', async () => {
    const { exercise, option } = await seedExerciseWithCache();
    await deleteExerciseOption(option._id.toString());
    assert.equal(await cacheCountFor(exercise._id), 0);
  });

  it('khong dung cham cache cua exercise khac', async () => {
    const { exercise: exerciseA } = await seedExerciseWithCache();
    const { exercise: exerciseB } = await seedExerciseWithCache();

    await updateExercise(exerciseA._id.toString(), { correct_answer: 'go' });

    assert.equal(await cacheCountFor(exerciseA._id), 0);
    assert.equal(await cacheCountFor(exerciseB._id), 1);
  });
});
