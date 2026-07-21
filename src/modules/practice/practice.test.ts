import { after, before, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import mongoose, { Types } from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { ExerciseModel, ExerciseOptionModel } from '../exercises/model.js';
import { UserExerciseAnswerModel } from '../progress/model.js';
import { UserModel, type UserDocument } from '../auth/model.js';
import { LeaderboardModel } from '../leaderboard/model.js';
import { HeartModel } from '../hearts/model.js';
import { AchievementModel, UserAchievementModel } from '../achievements/model.js';
import { buildPackComposition } from './composition.js';
import { PracticeAttemptModel } from './model.js';
import {
  generatePracticePack,
  getWrongAnswerPack,
  submitPractice,
  submitWrongAnswerReview,
} from './service.js';
import { MAX_HEARTS } from '../hearts/service.js';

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
  await Promise.all([
    HeartModel.deleteMany({}),
    UserModel.deleteMany({}),
    ExerciseModel.deleteMany({}),
    ExerciseOptionModel.deleteMany({}),
    UserExerciseAnswerModel.deleteMany({}),
    PracticeAttemptModel.deleteMany({}),
    LeaderboardModel.deleteMany({}),
    AchievementModel.deleteMany({}),
    UserAchievementModel.deleteMany({}),
  ]);
});

async function createUser(): Promise<UserDocument> {
  return UserModel.create({
    email: `${new Types.ObjectId().toString()}@example.com`,
    role: 'student',
    total_xp: 0,
    current_level: 'beginner',
    streak_count: 0,
  });
}

describe('Practice Composition Logic', () => {
  it('should generate a 5/3/2 mix under normal conditions', () => {
    const available = { easy: 10, medium: 10, hard: 10 };
    const mix = buildPackComposition(available);
    assert.deepEqual(mix, { easy: 5, medium: 3, hard: 2 });
  });

  it('should refill shortfall greedily in easy -> medium -> hard order', () => {
    const available = { easy: 10, medium: 0, hard: 0 };
    const mix = buildPackComposition(available);
    assert.deepEqual(mix, { easy: 10, medium: 0, hard: 0 });

    const available2 = { easy: 6, medium: 4, hard: 0 };
    const mix2 = buildPackComposition(available2);
    // Mix target is 5/3/2. Take Math.min(5, 6)=5, Math.min(3, 4)=3, Math.min(2, 0)=0. Sum=8, shortfall=2.
    // Refill easy: min(2, 6-5) = 1. easy becomes 6. shortfall=1.
    // Refill medium: min(1, 4-3) = 1. medium becomes 4. shortfall=0.
    assert.deepEqual(mix2, { easy: 6, medium: 4, hard: 0 });
  });

  it('should throw badRequest error if total available exercises is less than 10', () => {
    const available = { easy: 3, medium: 3, hard: 3 }; // Total 9
    assert.throws(() => buildPackComposition(available), /Ngan hang cau hoi chua du 10 cau de luyen tap/);
  });
});

describe('Practice Pack Generation', () => {
  it('should generate a pack of 10 random exercises with options', async () => {
    // Seed 10 exercises (5 easy, 3 medium, 2 hard)
    const lessonId = new Types.ObjectId();
    const easyExs = [];
    for (let i = 0; i < 5; i++) {
      easyExs.push(
        ExerciseModel.create({
          lesson_id: lessonId,
          question: `Easy Q ${i}`,
          exercise_type: 'translate',
          level: 'easy',
          correct_answer: 'ans',
          order_index: i,
        })
      );
    }
    const medExs = [];
    for (let i = 0; i < 3; i++) {
      medExs.push(
        ExerciseModel.create({
          lesson_id: lessonId,
          question: `Med Q ${i}`,
          exercise_type: 'multiple_choice',
          level: 'medium',
          correct_answer: 'ans',
          order_index: i,
        })
      );
    }
    const hardExs = [];
    for (let i = 0; i < 2; i++) {
      hardExs.push(
        ExerciseModel.create({
          lesson_id: lessonId,
          question: `Hard Q ${i}`,
          exercise_type: 'listening',
          level: 'hard',
          correct_answer: 'ans',
          order_index: i,
        })
      );
    }

    const seededExs = await Promise.all([...easyExs, ...medExs, ...hardExs]);

    // Seed options for multiple choice
    const option = await ExerciseOptionModel.create({
      exercise_id: seededExs[5]._id, // First medium question
      option_text: 'option a',
      is_correct: true,
      order_index: 1,
    });

    const pack = await generatePracticePack();
    assert.equal(pack.length, 10);

    const easyInPack = pack.filter((ex) => ex.level === 'easy');
    const medInPack = pack.filter((ex) => ex.level === 'medium');
    const hardInPack = pack.filter((ex) => ex.level === 'hard');

    assert.equal(easyInPack.length, 5);
    assert.equal(medInPack.length, 3);
    assert.equal(hardInPack.length, 2);

    const exWithOptions = pack.find((ex) => ex._id === seededExs[5]._id.toString());
    assert.ok(exWithOptions);
    assert.equal(exWithOptions.options.length, 1);
    assert.equal(exWithOptions.options[0]._id, option._id.toString());
  });
});

describe('Practice Submission', () => {
  it('should score answers, deduct hearts, reward XP on pass, and track attempts', async () => {
    const user = await createUser();
    const lessonId = new Types.ObjectId();

    // Create 10 exercises
    const exPromises = [];
    for (let i = 0; i < 10; i++) {
      exPromises.push(
        ExerciseModel.create({
          lesson_id: lessonId,
          question: `Q ${i}`,
          exercise_type: 'translate',
          level: 'easy',
          correct_answer: `correct-${i}`,
          order_index: i,
        })
      );
    }
    const exercises = await Promise.all(exPromises);

    // Initial heart check
    await HeartModel.create({
      user_id: user._id,
      current_hearts: 10,
      max_hearts: MAX_HEARTS,
      last_refill_at: new Date(),
    });

    // 8 correct, 2 incorrect answers (score = 80, should pass)
    const answers = exercises.map((ex, idx) => ({
      exerciseId: ex._id.toString(),
      userAnswer: idx < 8 ? `correct-${idx}` : 'wrong answer',
    }));

    const result = await submitPractice(user, answers);
    assert.equal(result.totalQuestions, 10);
    assert.equal(result.correctAnswers, 8);
    assert.equal(result.score, 80);
    assert.equal(result.earnedXp, 10);
    assert.equal(result.currentHearts, 8); // Deducted 2 hearts

    // Verify database entries
    const attempt = await PracticeAttemptModel.findOne({ user_id: user._id });
    assert.ok(attempt);
    assert.equal(attempt.score, 80);
    assert.equal(attempt.earned_xp, 10);

    const updatedUser = await UserModel.findById(user._id);
    assert.equal(updatedUser?.total_xp, 10);

    const leaderboard = await LeaderboardModel.findOne({ user_id: user._id });
    assert.equal(leaderboard?.xp, 10);
  });

  it('should deduct hearts but award 0 XP on failing scores (< 70)', async () => {
    const user = await createUser();
    const lessonId = new Types.ObjectId();

    const exPromises = [];
    for (let i = 0; i < 10; i++) {
      exPromises.push(
        ExerciseModel.create({
          lesson_id: lessonId,
          question: `Q ${i}`,
          exercise_type: 'translate',
          level: 'easy',
          correct_answer: `correct-${i}`,
          order_index: i,
        })
      );
    }
    const exercises = await Promise.all(exPromises);

    await HeartModel.create({
      user_id: user._id,
      current_hearts: 10,
      max_hearts: MAX_HEARTS,
      last_refill_at: new Date(),
    });

    // 5 correct, 5 incorrect answers (score = 50, should fail)
    const answers = exercises.map((ex, idx) => ({
      exerciseId: ex._id.toString(),
      userAnswer: idx < 5 ? `correct-${idx}` : 'wrong answer',
    }));

    const result = await submitPractice(user, answers);
    assert.equal(result.score, 50);
    assert.equal(result.earnedXp, 0);
    assert.equal(result.currentHearts, 5); // Deducted 5 hearts

    const attempt = await PracticeAttemptModel.findOne({ user_id: user._id });
    assert.equal(attempt?.score, 50);
    assert.equal(attempt?.earned_xp, 0);

    const updatedUser = await UserModel.findById(user._id);
    assert.equal(updatedUser?.total_xp, 0);
  });

  it('should throw 403 when user is out of hearts', async () => {
    const user = await createUser();
    const lessonId = new Types.ObjectId();

    const exPromises = [];
    for (let i = 0; i < 10; i++) {
      exPromises.push(
        ExerciseModel.create({
          lesson_id: lessonId,
          question: `Q ${i}`,
          exercise_type: 'translate',
          level: 'easy',
          correct_answer: `correct-${i}`,
          order_index: i,
        })
      );
    }
    const exercises = await Promise.all(exPromises);

    await HeartModel.create({
      user_id: user._id,
      current_hearts: 0, // 0 hearts
      max_hearts: MAX_HEARTS,
      last_refill_at: new Date(),
    });

    const answers = exercises.map((ex) => ({
      exerciseId: ex._id.toString(),
      userAnswer: 'correct',
    }));

    await assert.rejects(
      submitPractice(user, answers),
      /Ban da het tim/
    );
  });

  it('should unlock achievements if threshold is reached', async () => {
    const user = await createUser();
    const lessonId = new Types.ObjectId();

    // Create 10 exercises
    const exPromises = [];
    for (let i = 0; i < 10; i++) {
      exPromises.push(
        ExerciseModel.create({
          lesson_id: lessonId,
          question: `Q ${i}`,
          exercise_type: 'translate',
          level: 'easy',
          correct_answer: `correct-${i}`,
          order_index: i,
        })
      );
    }
    const exercises = await Promise.all(exPromises);

    await HeartModel.create({
      user_id: user._id,
      current_hearts: 10,
      max_hearts: MAX_HEARTS,
      last_refill_at: new Date(),
    });

    // Create achievement requiring 10 XP
    const achievement = await AchievementModel.create({
      name: 'First steps',
      description: 'Reach 10 XP',
      required_xp: 10,
      icon_url: 'icon.png',
    });

    const answers = exercises.map((ex, idx) => ({
      exerciseId: ex._id.toString(),
      userAnswer: `correct-${idx}`,
    }));

    const result = await submitPractice(user, answers);
    assert.equal(result.unlockedAchievements.length, 1);
    assert.equal((result.unlockedAchievements[0] as any)._id.toString(), achievement._id.toString());

    const exists = await UserAchievementModel.exists({
      user_id: user._id,
      achievement_id: achievement._id,
    });
    assert.ok(exists);
  });
});

describe('Wrong Answer Review', () => {
  it('returns only exercises whose latest answer is wrong for the current user', async () => {
    const user = await createUser();
    const otherUser = await createUser();
    const lessonId = new Types.ObjectId();
    const [correctedExercise, pendingExercise, otherExercise, unclassifiedExercise] =
      await ExerciseModel.create([
      {
        lesson_id: lessonId,
        question: 'Corrected question',
        exercise_type: 'translate',
        level: 'easy',
        correct_answer: 'corrected',
        order_index: 1,
      },
      {
        lesson_id: lessonId,
        question: 'Pending question',
        exercise_type: 'multiple_choice',
        level: 'easy',
        correct_answer: 'pending',
        order_index: 2,
      },
      {
        lesson_id: lessonId,
        question: 'Other user question',
        exercise_type: 'translate',
        level: 'easy',
        correct_answer: 'other',
        order_index: 3,
      },
      {
        lesson_id: lessonId,
        question: 'Unclassified legacy answer',
        exercise_type: 'translate',
        level: 'easy',
        correct_answer: 'legacy',
        order_index: 4,
      },
    ]);
    await ExerciseOptionModel.create({
      exercise_id: pendingExercise._id,
      option_text: 'pending',
      is_correct: true,
      order_index: 1,
    });

    const now = Date.now();
    await UserExerciseAnswerModel.create([
      {
        user_id: user._id,
        exercise_id: correctedExercise._id,
        user_answer: 'wrong',
        is_correct: false,
        answered_at: new Date(now - 3000),
      },
      {
        user_id: user._id,
        exercise_id: correctedExercise._id,
        user_answer: 'corrected',
        is_correct: true,
        answered_at: new Date(now - 1000),
      },
      {
        user_id: user._id,
        exercise_id: pendingExercise._id,
        user_answer: 'wrong',
        is_correct: false,
        answered_at: new Date(now - 2000),
      },
      {
        user_id: otherUser._id,
        exercise_id: otherExercise._id,
        user_answer: 'wrong',
        is_correct: false,
        answered_at: new Date(now),
      },
      {
        user_id: user._id,
        exercise_id: unclassifiedExercise._id,
        user_answer: 'legacy answer without correctness flag',
        answered_at: new Date(now),
      },
    ]);

    const result = await getWrongAnswerPack(user._id.toString());
    assert.equal(result.total, 1);
    assert.equal(result.items.length, 1);
    assert.equal(result.items[0]?._id, pendingExercise._id.toString());
    assert.equal(result.items[0]?.options.length, 1);
    assert.equal(result.items[0]?.last_user_answer, 'wrong');
  });

  it('updates latest mistake status without changing hearts, XP, or attempts', async () => {
    const user = await createUser();
    const lessonId = new Types.ObjectId();
    const exercises = await ExerciseModel.create([
      {
        lesson_id: lessonId,
        question: 'First review question',
        exercise_type: 'translate',
        level: 'easy',
        correct_answer: 'first',
        order_index: 1,
      },
      {
        lesson_id: lessonId,
        question: 'Second review question',
        exercise_type: 'translate',
        level: 'easy',
        correct_answer: 'second',
        order_index: 2,
      },
    ]);
    await UserExerciseAnswerModel.create(
      exercises.map((exercise) => ({
        user_id: user._id,
        exercise_id: exercise._id,
        user_answer: 'wrong',
        is_correct: false,
        answered_at: new Date(),
      }))
    );
    await HeartModel.create({
      user_id: user._id,
      current_hearts: 7,
      max_hearts: MAX_HEARTS,
      last_refill_at: new Date(),
    });

    const result = await submitWrongAnswerReview(user, [
      {
        exerciseId: exercises[0]._id.toString(),
        userAnswer: 'first',
      },
      {
        exerciseId: exercises[1]._id.toString(),
        userAnswer: 'still wrong',
      },
    ]);

    assert.deepEqual(result, {
      totalQuestions: 2,
      correctAnswers: 1,
      score: 50,
      remainingWrongAnswers: 1,
    });
    assert.equal((await HeartModel.findOne({ user_id: user._id }))?.current_hearts, 7);
    assert.equal((await UserModel.findById(user._id))?.total_xp, 0);
    assert.equal(await PracticeAttemptModel.countDocuments({ user_id: user._id }), 0);

    const remaining = await getWrongAnswerPack(user._id.toString());
    assert.equal(remaining.total, 1);
    assert.equal(remaining.items[0]?._id, exercises[1]._id.toString());
  });

  it('rejects exercises that are not pending mistakes', async () => {
    const user = await createUser();
    const exercise = await ExerciseModel.create({
      lesson_id: new Types.ObjectId(),
      question: 'Not pending',
      exercise_type: 'translate',
      level: 'easy',
      correct_answer: 'answer',
      order_index: 1,
    });

    await assert.rejects(
      submitWrongAnswerReview(user, [
        {
          exerciseId: exercise._id.toString(),
          userAnswer: 'answer',
        },
      ]),
      /khong con trong danh sach cau sai/
    );
  });
});
